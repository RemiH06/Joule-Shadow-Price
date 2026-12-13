"""
I7 (a): ¿el costo de decodificar de Mamba deja de crecer con el contexto, y desde dónde gana?
Pesos al azar: e_inf no depende de los pesos. En el WSL de Pixilate, con el venv de I7
(torch 2.10, porque es la versión con rueda de mamba-ssm), Llama y Mamba en la misma sesión:

    ~/venvs/jsp-i7/bin/python pixilate/i7_piloto.py probar      # decodificar = pasada completa, y tamaños
    ~/venvs/jsp-i7/bin/python pixilate/i7_piloto.py medir

Decodificación: se llena la caché con P tokens fuera de la ventana y se miden pasos de un token
(de 64 en 64, regresando la caché a P). Llama va con dos cachés: `copia` es la de transformers, que
copia K/V entera en cada token, y `reservada` escribe en su lugar. La diferencia es software, no
arquitectura. Mamba usa los kernels de mamba-ssm y causal-conv1d desde transformers.
"""

from __future__ import annotations

import argparse
import logging
import time
from datetime import datetime
from pathlib import Path

import torch

import i6_inferencia as inf
import i6_llm as i6
from jsp import count_torch_bytes

SALIDA = Path(__file__).resolve().parent / "resultados" / "i7"
PASOS = 64
REGIMENES = [(p, b) for b in (1, 16) for p in (256, 1024, 4096, 8192)]
CTX_MAX = 16384


def construir(nombre: str, device: str, dtype=torch.bfloat16):
    from transformers import Mamba2Config, Mamba2ForCausalLM, MambaConfig, MambaForCausalLM

    comun = dict(vocab_size=i6.VOCAB, tie_word_embeddings=True, bos_token_id=0, eos_token_id=0, pad_token_id=0)
    torch.manual_seed(i6.SEMILLA)
    if nombre.startswith("llama"):
        kv = 1 if "kv1" in nombre else 8
        m = i6.construir(i6.Corrida(8, 512, 8, kv, 0), ctx_max=CTX_MAX)
    elif nombre == "mamba1-L16-d512":
        m = MambaForCausalLM(MambaConfig(hidden_size=512, num_hidden_layers=16, state_size=16, expand=2, **comun))
    else:
        capas, d = (16, 512) if nombre == "mamba2-L16-d512" else (7, 768)  # el kernel de convolución pide 4d + 256 + cabezas múltiplo de 8
        m = Mamba2ForCausalLM(Mamba2Config(hidden_size=d, num_hidden_layers=capas, state_size=128, expand=2,
                                           head_dim=64, num_heads=2 * d // 64, n_groups=1, **comun))
    return m.to(device=device, dtype=dtype).eval()


ARQUITECTURAS = ["llama-L8-d512", "llama-L8-d512-kv1", "mamba1-L16-d512", "mamba2-L16-d512", "mamba2-L7-d768"]


def con_cache(m, cache) -> dict:
    """Cada familia nombra distinto el argumento, e ignora sin avisar el de la otra."""
    return {"past_key_values" if m.config.model_type == "llama" else "cache": cache, "use_cache": True}


def cache_nueva(m, reservada: bool, lugar: int):
    from transformers import DynamicCache
    from transformers.cache_utils import Cache, DynamicLayer

    class CapaReservada(DynamicLayer):
        """K/V en un bloque de tamaño fijo; `update` escribe en su lugar y regresa una vista sin copiar."""

        def update(self, k, v, *args, **kwargs):
            if not self.is_initialized:
                self.lazy_initialization(k, v)
                self.bk = k.new_empty((*k.shape[:2], lugar, k.shape[-1]))
                self.bv = v.new_empty(self.bk.shape)
            n = self.get_seq_length()
            fin = n + k.shape[-2]
            self.bk[:, :, n:fin] = k
            self.bv[:, :, n:fin] = v
            self.keys, self.values = self.bk[:, :, :fin], self.bv[:, :, :fin]
            return self.keys, self.values

    if reservada:
        return Cache(layers=[CapaReservada() for _ in range(m.config.num_hidden_layers)])
    return DynamicCache(config=m.config)


def llenar(m, ids, reservada: bool):
    """Caché tras leer `ids`, sin los logits intermedios."""
    cache = cache_nueva(m, reservada, ids.shape[1] + PASOS)
    with torch.inference_mode():
        m(input_ids=ids, logits_to_keep=1, **con_cache(m, cache))
    return cache


def bytes_cache(cache) -> int:
    """Bytes que hay que recordar: K/V de atención, o estado recurrente más el de la convolución."""
    total = 0
    for capa in cache.layers:
        if getattr(capa, "keys", None) is not None:
            total += capa.keys.numel() * capa.keys.element_size() + capa.values.numel() * capa.values.element_size()
        for campo in ("conv_states", "recurrent_states"):
            for t in (getattr(capa, campo, None) or {}).values():
                total += t.numel() * t.element_size()
    return total


def decodificador(m, cache, ids):
    """Función que hace PASOS pasos de un token y deja la caché de atención como estaba."""
    tok = ids[:, -1:]

    def f(pasos: int = PASOS):
        t = tok
        with torch.inference_mode():
            for _ in range(pasos):
                t = m(input_ids=t, logits_to_keep=1, **con_cache(m, cache)).logits[:, -1:].argmax(-1)
            if m.config.model_type == "llama":
                cache.crop(-pasos)
        return t

    return f


def prompts(b: int, p: int, device: str) -> torch.Tensor:
    return torch.randint(1, i6.VOCAB, (b, p), generator=torch.Generator().manual_seed(i6.SEMILLA)).to(device)


def variantes(nombre: str) -> list[tuple[str, bool]]:
    return [("copia", False), ("reservada", True)] if nombre.startswith("llama") else [("estado", False)]


def probar(args) -> None:
    """
    Leer de corrido y leer token por token deben coincidir; si no, la caché o el kernel están mal. Se pide el
    mismo token en todas las posiciones y menos de 1 % de diferencia: los kernels de Mamba-2 en fp32 se separan
    0.2 a 0.8 % de la referencia (CPU, fp64) por redondeo, igual de corrido que por pasos y sin crecer con la posición.
    """
    logging.getLogger("transformers").setLevel(logging.WARNING)
    ids = prompts(2, 80, args.device)
    for nombre in ARQUITECTURAS:
        m = construir(nombre, args.device, torch.float32)
        with torch.inference_mode():
            entero = m(input_ids=ids, use_cache=False).logits
        for var, reservada in variantes(nombre):
            cache = llenar(m, ids[:, :64], reservada)
            with torch.inference_mode():
                uno = torch.cat([m(input_ids=ids[:, i: i + 1], **con_cache(m, cache)).logits
                                 for i in range(64, 80)], 1)
            error = ((uno - entero[:, 64:]).abs().max() / entero.abs().max()).item()
            mismo = bool((uno.argmax(-1) == entero[:, 64:].argmax(-1)).all())
            print(f"{nombre:20s} {var:10s} {sum(p.numel() for p in m.parameters()) / 1e6:5.1f}M  "
                  f"error relativo máx {error:.1e}  {'ok' if error < 1e-2 and mismo else 'MAL'}", flush=True)
        m = m.to(torch.bfloat16)
        x = prompts(1, 256, args.device)
        cache = llenar(m, x, False)
        n = count_torch_bytes(lambda: decodificador(m, cache, x)(4))
        print(f"{'':20s} memoria por secuencia con 256 tokens: {bytes_cache(cache) / 1e6:.2f} MB; por token, "
              f"{n.total / 4e6:.1f} MB y {n.operations / 4:.0f} operaciones (sin contar los kernels propios)", flush=True)
        del m, cache
        torch.cuda.empty_cache()


def medir(args) -> None:
    torch.cuda.set_per_process_memory_fraction(i6.TOPE_VRAM)
    cpu = inf.cpu_lector()
    time.sleep(0 if args.rapido else 30)  # que la GPU se asiente (I2)
    ini = inf.reposo(2 if args.rapido else 20, cpu)
    print(f"P_idle inicial: GPU {ini[0]:.2f} W, CPU {ini[1]} W", flush=True)
    ventana, reps = (0.2, 1) if args.rapido else (3.0, 3)
    ruta = SALIDA / f"piloto_{datetime.now():%Y%m%d_%H%M}.csv"
    filas = []
    for rep in range(reps):  # una vuelta completa por repetición: la deriva de la sesión no cae en un solo modelo
        orden = ARQUITECTURAS[rep % len(ARQUITECTURAS):] + ARQUITECTURAS[: rep % len(ARQUITECTURAS)]
        for nombre in orden:
            m = construir(nombre, "cuda")
            base = {"modelo": nombre, "parametros": sum(p.numel() for p in m.parameters()), "rep": rep}
            for p, b in REGIMENES:
                ids = prompts(b, p, "cuda")
                for var, reservada in variantes(nombre):
                    cache = llenar(m, ids, reservada)
                    f = decodificador(m, cache, ids)
                    n = count_torch_bytes(lambda: f(4))
                    filas.append({**base, "cache": var, "regimen": "decodificar", "contexto": p, "lote": b,
                                  "tokens": b * PASOS, "bytes_cache": bytes_cache(cache) / b,
                                  "bytes": n.total / 4 * PASOS, "ops": n.operations / 4 * PASOS,
                                  **inf.medir(f, ventana, "cuda", cpu)})
                    del cache, f
                leer = lambda: llenar(m, ids, True if nombre.startswith("llama") else False)
                filas.append({**base, "cache": "", "regimen": "leer", "contexto": p, "lote": b, "tokens": b * p,
                              "bytes_cache": 0, "bytes": 0, "ops": 0, **inf.medir(leer, ventana, "cuda", cpu)})
                torch.cuda.empty_cache()
            print(f"rep {rep} {nombre}: " + "  ".join(
                f"{r['cache'][:3]}{r['contexto']}x{r['lote']} {1e3 * r['joules_gpu'] / r['tokens']:.1f}"
                for r in filas if r["modelo"] == nombre and r["rep"] == rep and r["regimen"] == "decodificar")
                  + " mJ/token de GPU", flush=True)
            inf.guardar(ruta, filas, ini, ini)
            del m
            torch.cuda.empty_cache()
    fin = inf.reposo(2 if args.rapido else 20, cpu)
    print(f"P_idle final: GPU {fin[0]:.2f} W, CPU {fin[1]} W")
    inf.guardar(ruta, filas, ini, fin)
    print(f"Guardado: {ruta}")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("que", choices=["probar", "medir"])
    p.add_argument("--device", default="cuda")
    p.add_argument("--rapido", action="store_true", help="ventanas cortas, para probar el script: no sirve como medición")
    a = p.parse_args()
    {"probar": probar, "medir": medir}[a.que](a)
