# Joule Shadow Price: choosing models with a price on the energy they use

**Lambda R. Heredia**

Draft of December 13, 2026. Code and data: <https://github.com/RemiH06/Joule-Shadow-Price> · [Versión en español](articulo.md)

## Abstract

Choosing a model by its error leaves out what it costs to train and to use, and when that cost is considered at all it is usually counted in parameters or FLOPs. I propose the Joule Shadow Price (JSP), which adds to each model's out-of-sample risk its life-cycle energy, in measured Joules, multiplied by a price μ. The price is not chosen by hand: it is the dual variable of a declared energy budget. The form "risk plus price times cost" has precedents. What I contribute is using it with measured energy for both training and use, treating the way a model is run as one more candidate, and choosing architectures without training them, then training them to check. On an RTX 3060, four implementations of the same attention operation differ by up to 14 times in energy with the same FLOPs. The energy per prediction of an already trained classifier varies 19-fold depending on how it is run, while its error does not move. For language models of my own, with up to 85 million parameters, the error and training energy of six new architectures were predicted with mean errors of 0.023 nats and 5.7%. I also show where the criterion adds little and how fragile the choice can be. Everything was measured on a single machine, and the coefficients do not transfer to another.

## 1. Introduction

Choosing a model usually starts with the question of which one makes fewer mistakes, and it almost always ends there too. When someone does look at the cost (because the budget has already run out, or because the model simply does not fit on the card), the usual thing is to count parameters or FLOPs, which are convenient numbers: they come from the architecture, they do not depend on the machine, and nobody has to measure anything. I think that convenience is expensive. On the card I used for this work, a desktop RTX 3060, FlashAttention (Dao et al., 2022) counts 16.7% more FLOPs than unfused attention during training and uses three to four times less energy, so a criterion based on FLOPs does not merely fall short, it ranks the two implementations backwards. I started there myself: the first version of this criterion penalized FLOPs, and its winner could change depending on whether I counted them one by one or in millions [Appendix A]. What should a model pay for, then? My proposal is to charge it for the Joules it uses in training and in use, at a price that I do not set, because it comes from the budget that each person declares.

That FLOPs are not energy is already known. Chung et al. (2026) show it with 46 models, and several earlier works separate computation from memory traffic. What interests me is what to do with that fact when it is time to choose, because an energy measurement does not decide anything on its own either: if a model uses ten times more energy and is wrong slightly less often, we need to know how much that "slightly" is worth. Given a budget B in Joules, linear programming answers the question without asking for anyone's opinion. The dual variable of the budget constraint, which economists call a shadow price, says how much the risk would drop if there were one more Joule to spend. That number is μ, and with it every model gets a score that can be compared:

$$\mathrm{JSP}(m) = \hat r(m) + \mu\,C(m), \qquad C(m) = E_{\text{train}}(m) + N_{\inf}\,e_{\inf}(m).$$

Here $\hat r$ is the risk per example on data the model has not seen, $E_{\text{train}}$ is the energy in Joules of training it once, $e_{\inf}$ is the energy of each prediction, and $N_{\inf}$ is how many predictions we expect to make.

This form is not new, and I would rather say so now. Moussa (2023) had already added the cost of computation to an AIC-type criterion, using the multiplier of a budget, in computational chemistry. Sardana et al. (2024) had already brought training and use together in scaling laws, in FLOPs and in dollars. What I did not find in print, with the caveat that my search was methodical but not exhaustive, are these three things:

1. **The price as the dual of a budget in measured Joules**, along with the range of prices over which each model wins and what is lost by settling for a single one.
2. **The model and the way it is run in the same comparison.** Numerical precision, batch size, power cap and even the device are candidates, just like another architecture.
3. **Architectures chosen in life-cycle Joules without training them**, and trained afterwards to see whether the prediction held.

The rest of the paper follows that order. Section 2 reviews where each piece comes from, Section 3 sets out the criterion, and Section 4 explains how energy is measured and predicted. Section 5 presents the results, first with small classifiers and then with language models. Section 6 asks how far the choice can be trusted, and Section 7 gathers what this work cannot say.

## 2. Related work

**Charging for computation in model selection.** The most direct precedent is Moussa (2023). To choose among models for atomistic simulation, that work adds the fit, a penalty on parameters (Akaike's or Takeuchi's) and a term γ(t − t₀), where t is the CPU time needed to apply the model and γ is the multiplier of a computational budget. It also randomizes between two models to meet the budget exactly and uses the convex hull, two ideas that will come up here. JSP differs in that risk is measured out of sample and carries no parameter term, in that the cost is measured Joules, and in that training is charged as well. As far as I could check, only two papers cite that article, both in chemistry.

Ignatov (2026, a November preprint) is the closest work in machine learning. It minimizes ln ε + λ ln C, where ε is the error and C the cost, and proves that only the vertices of the hull can win. It also requires the rule not to depend on units, and shows what happens otherwise: when switching from GFLOP to MFLOP, the ratio of accuracy to the logarithm of the cost picks a different winner on 94 of 96 frontiers. The difference lies in the question. Ignatov assumes that nobody declared a budget and derives a reasonable price from the shape of the frontier; I ask for the budget and the expected use, and compute what is best given both. Section 5.1 compares the two answers, because they are not always different.

Agarwal et al. (2012) also work with limited computation, but they allocate it during the search. Yang et al. (2019) use the dual variable of an energy budget to compress a network, which is the same mechanism applied to another problem.

**Mixing models.** The geometry behind all this is old: Provost and Fawcett (2001) were already comparing classifiers with the convex hull of the ROC curve when costs were uncertain. For language models, RouterBench (Hu et al., 2024) places cost and quality on a plane and mixes models at random along the hull, although it only counts the cost of use. Khosravi and Huo (2026, preprint) assign a model to each type of work under a budget and uncertain scores, without energy or training. Wan et al. (2026) also speak of a shadow price, in their case to decide how much a model should reason on each query; the name is similar, the decision is a different one.

**The shortest code with limited computation.** Leaving the parameter penalty out of the risk can be read as data compression [Section 3.2]. Finzi et al. (2026, preprint) define the shortest code among programs that run within a bounded time, and that time pays for repeating the training and evaluating the data, which is almost the constraint I use, with FLOPs where I have Joules. They also pay for the description of the model, and they do not put a price on time. Blier and Ollivier (2018) and Bornschein et al. (2020, 2022) had already used predictive codes to evaluate and choose networks.

**Architecture and use.** Sardana et al. (2024) look for the model size and amount of data that minimize training plus use at a fixed quality, and find that with heavy use it pays to train smaller models for longer. Bian et al. (2025, 2026) and Sun et al. (2026, preprint) put the shape of the model (depth, width, shared heads) into the scaling law and choose by latency or throughput. Their line of work is more advanced than mine in one specific way, because their law can tell a wide model from a deep one when both have the same number of parameters. Chen et al. (2025) choose size and head grouping according to context length, in FLOPs and memory. D'Ambrosia et al. (2026) do put generalization error and energy in the same formula, for one-parameter linear regression, with Landauer's limit as the energy and a price that comes from outside.

**Physical models of energy.** Adding computation and memory, each with its own coefficient, is common ground. Zoubeirou a Mayaki (2026) does it for fine-tuning Transformers, Vartziotis et al. (2026) with constants from the literature, and Niu et al. (2026) with active bytes and time. SIMPLE (Pizzini Cavagna et al., 2026) reaches a 12% error on 13 models on an H100, and reports that FLOPs and memory alone stop at 39%, a warning that something is missing. All of these are preprints, and almost all of them measure data-center cards.

**Breaking ties.** The rule I use for ties [Section 6] is not mine either. It is the modified one-standard-error rule of Yates et al. (2021), and Kohyarnejadfard and Reavie (2026, preprint) already break ties by cost, in seconds of computation.

| Work | What it shares with JSP | What differs |
|---|---|---|
| Moussa 2023 | criterion + multiplier × computation, random mixing, hull | CPU time; penalizes parameters; does not charge for training |
| Ignatov 2026 | only vertices win; independent of units | cost in logarithm; price derived from the frontier, with no budget |
| Yang et al. 2019 | dual of an energy budget | compresses one network; inference only |
| Sardana et al. 2024 | training + use | FLOPs and dollars, at fixed quality |
| Hu et al. 2024 | hull and model mixing | cost of use only |
| Khosravi and Huo 2026 | budget with uncertain evaluation | integer assignment; no energy or training |
| Finzi et al. 2026 | shortest code with bounded computation | FLOPs; pays for describing the model; puts no price on time |
| Bian et al. 2025, 2026; Sun et al. 2026 | architecture chosen with a scaling law | latency or throughput; their law does see shape |
| D'Ambrosia et al. 2026 | generalization and energy in one formula | linear regression, theoretical energy, external price |

## 3. The criterion

### 3.1 From the budget to the price

There are m candidates that have already been evaluated. For candidate i we know its risk $\hat r_i$, measured on validation data, and its cost $C_i$ in Joules. Whoever is going to use the model declares a budget B. The problem would be to pick the lowest risk among those that fit, but solved that way it yields no price. The version that does yield one allows splitting: each candidate gets a weight $w_i$, and we solve

$$\min_{w}\ \sum_i w_i\,\hat r_i \quad\text{subject to}\quad \sum_i w_i\,C_i \le B,\qquad \sum_i w_i = 1,\qquad w \ge 0.$$

This is a small linear program that any library solves in milliseconds (I use HiGHS through SciPy), and μ is the dual variable of the first constraint. It is measured in nats per example per Joule. In one of the datasets I use, with B = 20 J, it equals 0.00061: one more Joule of budget would buy about six ten-thousandths of a nat. If there is budget to spare, μ is zero, because an extra Joule buys nothing, and JSP reduces to choosing the lowest risk. No special case is needed, then, for when energy does not matter.

### 3.2 Why the risk carries no parameter term

AIC (Akaike, 1974) and BIC penalize parameters because they work with the fit on the same data used for training, which is always optimistic. On validation data that optimism is absent, and adding 2k would charge for it twice. (The first version of JSP did exactly that, and in neural networks the term swallowed all the others.)

There is another way to arrive at the same place. The log loss of a model on a data point is the length, in nats, of the code that model would use to compress it. The predictive minimum description length principle (Rissanen, 1984; Dawid, 1984) encodes each data point with what was learned from the previous ones, and the decoder rebuilds the model by repeating the training, so the parameters never need to be sent. Training and then validating is the block version of that code. The interesting part is that the decoder does pay for something: it has to train once and evaluate the model at every prediction, which is exactly $E_{\text{train}} + N_{\inf}\,e_{\inf}$. Seen this way, JSP looks for the shortest code whose decoder fits in the budget. This is an interpretation and not a description of what happens in practice, where one trains once and copies the weights, but it explains why the risk stands alone, and why the cost enters linearly and not as a logarithm, as it does in Levin's Kt complexity (1984), where what is paid for is finding the program.

### 3.3 Who can win

If we place the candidates on a plane of cost against risk, the line of slope −μ that touches them from below points to the winner. It follows that only the vertices of the lower convex hull can win. A model that is not on the hull can be the best in its energy range and still not win at any price.

![Energy against risk for the smoking candidates, with the convex hull, the 20 J budget and the duality gap](figuras/en/fig1.svg)

**Figure 1.** Where the price comes from, using the smoking models. Only those on the hull win. The line through mlp52 and mlp26 has slope −μ, and the orange bar is what is lost by choosing a single model instead of the mixture. The plot is cropped at 100 J; the most expensive models and those with the highest r̂ are left out.

The rest of the paper uses four properties, proved in Appendix B:

- **Each vertex wins over an interval of prices**, bounded by the slopes toward its neighbors. A wide interval is a choice that withstands changes in the budget. A narrow one warns that the model is almost tied with the one next to it.
- **There is a gap between the mixture and the single model.** The linear program can split between two models, and someone who is going to deploy only one cannot. The difference is the duality gap: it is zero if B falls exactly on a vertex of the hull or if there is budget to spare, and it is positive in between, even when the frontier looks perfectly convex.
- **Training and use cross over.** Two models cost the same at $N^* = (E_b - E_a)/(e_a - e_b)$ predictions. Before that point the one that is cheap to train wins, and after it the one that is cheap to use.
- **Units do not matter.** Going from J to mJ, or from nats to bits, rescales μ and leaves the choice intact.

One detail of Figure 1 is easy to miss. With B between two vertices, which is the normal case, μ is exactly the steepness of the segment that joins them, and the two tie in JSP. The criterion does not decide between them by itself. What decides is the budget, because one of the two does not fit, and that is why the price should always be reported together with the gap and not just the name of the winner.

### 3.4 Several resources

With K resources, each with its own budget, the same reasoning gives $\mathrm{JSP} = \hat r + \sum_k \mu_k C_k$, with one price per resource in its own units. This is useful, for example, to separate the energy of training from the energy of use when different people pay for them (Yun et al., 2024, already use two such budgets for mixture-of-experts models, without prices). Limits that do not accumulate, such as the memory of the card, carry no price: a model that does not fit cannot be run even once, and it is discarded beforehand. From here on I use a single resource.

## 4. Measuring and predicting energy

### 4.1 How it was measured

Everything was measured on the same desktop computer, with a 12 GB RTX 3060 and a Ryzen 7 5700X. The card has a counter that accumulates the Joules consumed, and the energy of a task is the difference between two readings. It sounds simple, but it is not quite. The counter updates every 100 ms, so a short task is almost pure rounding error, and a cold card consumes differently from a warm one: the same classifier measured anywhere between 3.7 and 13 J depending on the state of the GPU clock at that moment.

The protocol I settled on was to warm up for half a second, repeat the task within a window of at least two seconds, and divide by the number of repetitions. Each point was measured several times, rotating the order so that temperature would not favor anyone, and with the other processes on the card paused. With that, the variation between repetitions was between 0.1 and 4.6% in the attention experiment, and higher (up to 16%) when a single example is processed at a time. CPU energy was added from the language model experiments onward, by reading the package counter.

I distinguish two figures. **Total** energy is what the counter shows. **Dynamic** energy subtracts what the machine would have used while idle during that time. I use the total to choose, because idle power is paid for too, and the dynamic figure when I want to compare implementations. Which of the two is used can change the choice [Section 5.3], so it has to be stated.

### 4.2 The same FLOPs, a different energy

Attention is the best place to see the problem, because the same thing can be computed in several ways. I compared four implementations, with sequences of 512 to 4,096 tokens. In inference, all four perform exactly the same FLOPs. FlashAttention uses 77 to 82% less dynamic energy than unfused attention, and up to 14 times less than PyTorch's reference implementation, which raises the scores to 32 bits.

![Dynamic energy against FLOPs per sequence for four implementations of attention, in inference and in training](figuras/en/fig2.svg)

**Figure 2.** The same attention with four implementations, from 512 to 4,096 tokens, on logarithmic scales. With the same FLOPs in inference, energy changes more than 10-fold between PyTorch math (which computes in fp32) and FlashAttention. The longest PyTorch math point in training was not measured.

In training, FlashAttention recomputes the score matrix instead of reading it from memory. That is why it counts 16.7% more FLOPs, and even so it uses 66 to 74% less energy. Power barely changes across implementations (between 145 and 170 W at almost every point). What changes is the time, and the time follows the memory. Not even peak memory explains it: FlashAttention and the memory-efficient version take up the same space and perform the same operations, and the second uses 1.4 to 1.9 times as much energy.

Tian et al. (2025) measured complete models on an RTX 4090, and the savings were 23% for GPT-2 and 40% for ModernBERT. There is no contradiction, because here attention is isolated, and in a whole model its effect is diluted by everything else. One difference remains that I could not resolve: they report fewer FLOPs with FlashAttention and I count more in training, and their text does not say how they count them.

### 4.3 Predicting without measuring

Measuring every candidate is expensive, and with language models it is precisely what one cannot afford. The alternative is a physical model that adds up what can be counted, with a coefficient for each item:

$$E = e_{\text{flop}}\cdot\text{FLOPs} + e_{\text{byte}}\cdot\text{bytes} + e_{\text{op}}\cdot\text{operations}.$$

The bytes are those each operation reads and writes, computed with a tool that intercepts PyTorch calls, without hardware counters (the driver would not give me permission to use them). The third term charges for each operation the CPU sends to the card. With 54 configurations of attention and of a text classifier, FLOPs alone are off by 50% when predicting a configuration the fit has not seen. Adding bytes brings the error down to 25%, and adding operations to 17%.

![Mean relative error of the physical model with FLOPs, with bytes and with operations, on three sets of measurements](figuras/en/fig3.svg)

**Figure 3.** Error when predicting the energy of something the fit has not seen. For the LLM, the coefficients fitted on attention and bert-mini are used as they are, and there charging per operation makes things worse: from 32 to 49%. Refitted on my own architectures, the error drops to 7%.

The middle group in Figure 3 is the one I most want to show. I used those same coefficients, without refitting anything, to predict a language model, and there the per-operation term gets in the way: with FLOPs and bytes the error is 32%, and adding it raises the error to 49%. The reason is that this term does not describe the card. It is the time the GPU spends powered on, waiting for the CPU to send it work, and that depends on whatever software sits in between. Bytes helped all three times. Charging per operation helps a great deal when it is refitted for the software that will be used (for the architectures in Section 5.4 it lowers the error from 46 to 7%), and it should not be carried from one place to another.

Nor should the coefficients be read as the energy of an operation inside the chip. They came out at 6 pJ per FLOP in 16 bits and 517 pJ per byte. Per FLOP, that is about 8 times what Horowitz (2014) reports for arithmetic alone, because here each coefficient carries everything the card consumes around that operation.

There is also a cost that no count can see. Lowering the card's power cap from 170 to 100 W reduces the energy per prediction by 28 to 31%, in exchange for 13 to 21% more time. The FLOPs, the bytes, the operations and the output are identical. It is the strongest argument I have for measuring: the physical model is useful to discard candidates before trying them and to explain what was measured, and the final decision should rest on measurement whenever possible.

## 5. Results

### 5.1 JSP against other rules, with the same candidates

The first question is whether JSP chooses anything different from what is already in use. To answer it I took two classification problems with 100 candidates each, found by an automatic hyperparameter search. The first, *smoking*, predicts whether a person smokes from clinical data (55,692 records), using logistic regressions and small networks. The second, *IMDb* (Maas et al., 2011), predicts whether a movie review is positive, using regressions and networks on word counts, and pretrained Transformers fine-tuned to the task. The training energy of each candidate was measured, and here $N_{\inf}$ is zero, meaning that only training is charged.

All the rules see the same candidates and choose with the validation data. The models taken to the test set were retrained and evaluated separately. Names give the family and the trial number: *log* for logistic regressions, *mlp* for networks and *tra* for Transformers.

<!-- tabla-reglas: la escribe articulo/tabla.py -->

**smoking, B = 20 J** (μ = 0.00061 nats per J)

| Rule | Picks | r̂ | E_train (J) | Fits? | Accuracy | Test accuracy |
|---|---|---|---|---|---|---|
| Lowest risk | mlp0 | 0.452 | 187.3 | no | 0.765 | 0.766 |
| Best accuracy | mlp33 | 0.456 | 88.2 | no | 0.767 | 0.762 |
| AIC (logistic only) | log2 | 0.477 | 700.0 | no | 0.762 | 0.764 |
| BIC (logistic only) | log32 | 0.467 | 19.4 | yes | 0.754 | not measured |
| Accuracy / log₁₀ C, in J | log31 | 0.474 | 4.1 | yes | 0.737 | not measured |
| Accuracy / log₁₀ C, in mJ | log31 | 0.474 | 4.1 | yes | 0.737 | not measured |
| Ignatov's minimax price | log31 | 0.474 | 4.1 | yes | 0.737 | not measured |
| Lowest risk that fits in B | mlp51 | 0.463 | 17.7 | yes | 0.754 | 0.759 |
| JSP, with the tie rule | mlp52 | 0.465 | 9.4 | yes | 0.747 | 0.754 |
| JSP, LP mixture | 0.91 mlp26 + 0.09 mlp52 | 0.459 | 20.0 | yes | n/a | n/a |

**IMDb, B = 30 J** (μ = 0.0019 nats per J)

| Rule | Picks | r̂ | E_train (J) | Fits? | Accuracy | Test accuracy |
|---|---|---|---|---|---|---|
| Lowest risk | mlp16 | 0.228 | 106.3 | no | 0.910 | 0.905 |
| Best accuracy | tra10 | 0.241 | 27,813.9 | no | 0.917 | 0.911 |
| AIC (logistic only) | log3 | 0.373 | 201.3 | no | 0.861 | 0.866 |
| BIC (logistic only) | log26 | 0.353 | 34.6 | no | 0.864 | not measured |
| Accuracy / log₁₀ C, in J | log21 | 0.693 | 6.1 | yes | 0.734 | not measured |
| Accuracy / log₁₀ C, in mJ | mlp35 | 0.283 | 9.5 | yes | 0.878 | 0.885 |
| Ignatov's minimax price | mlp35 | 0.283 | 9.5 | yes | 0.878 | 0.885 |
| Lowest risk that fits in B | mlp13 | 0.282 | 14.9 | yes | 0.881 | 0.886 |
| JSP, with the tie rule | mlp35 | 0.283 | 9.5 | yes | 0.878 | 0.885 |
| JSP, LP mixture | 0.19 mlp35 + 0.81 mlp37 | 0.244 | 30.0 | yes | n/a | n/a |

<!-- fin tabla-reglas -->

AIC and BIC apply only to the logistic regressions because they need the degrees of freedom, which in a regression with an L1 penalty are the nonzero coefficients (Zou et al., 2007) and in a neural network nobody quite knows. I computed Ignatov's price with my own implementation of its definition, without checking it against the author's package.

Against the most common rule, keeping the best accuracy, the difference is large. On smoking, JSP goes from 0.762 down to 0.754 on the test set and uses about 9 times less energy. On IMDb it goes from 0.911 down to 0.885 with close to 2,700 times less, because the best accuracy belongs to a Transformer and JSP settles on a network over word counts. Is it worth losing two and a half points for that? There is no general answer, and that is precisely what the budget forces one to declare.

Against the rules that already take energy into account, the advantage is much smaller, and three things must be acknowledged:

1. **The lowest risk that fits in B comes very close.** JSP uses 47% less energy on smoking and 36% less on IMDb for a difference of 0.001 to 0.002 nats, and that saving is the work of the tie rule [Section 6], which picks the cheapest among those that cannot be told apart. It is not the work of μ. What μ adds is information that the other rule does not give: the price, the mixture and the gap, which is 0.005 nats on smoking and 0.038 on IMDb. In the second case the gap is saying that with a slightly larger budget (mlp37 costs 34.8 J) the risk would drop considerably.
2. **On IMDb, Ignatov's rule picks the same model without asking for a budget.** On smoking it does not: it goes down to 4.1 J and gives up another 0.009 nats. If nobody can really declare a budget, I think that rule is a reasonable option.
3. **BIC falls within the budget on smoking** because it penalizes parameters, and not because it sees the energy. AIC, on the same problem, picks a model that costs 700 J.

The table also shows the failure with units. On IMDb, the ratio of accuracy to the logarithm of the cost picks log21 if the cost is in Joules, and mlp35 if it is in millijoules. The candidates and the measurements are the same, and the winner is another one.

One IMDb result should be told in full, because it goes against JSP. On validation, three versions of DistilBERT (Sanh et al., 2019) tie with the best network over word counts (mlp16) while using 130 times more energy, and the rule picks the network. On the test set, the DistilBERT version that was taken that far did turn out better, with an accuracy of 0.912 against 0.905. The 5,000 validation examples were not enough to separate them. Whether those seven points per thousand justify 130 times the energy is another question that the criterion hands back in the form of a price.

### 5.2 The same network, run another way

A trained model can still be run in many ways. I took bert-mini (Turc et al., 2019), a classifier with 11 million parameters fine-tuned on IMDb, and tried three precisions, two implementations of attention, three batch sizes and three power caps. That makes 54 combinations with the same weights.

The risk moves by less than 0.0001 nats across all of them. The energy per prediction goes from 15 to 284 mJ, a factor of 19. With batches of 256, going from 32 to 16 bits divides it by three, and fused attention takes off a further 14 to 32%. Processing the reviews one at a time, instead of 256, multiplies it by 4 to 10, because the card sits waiting for the CPU. The power cap was already discussed [Section 4.3]. McDonald et al. (2022) saw something similar in training, 15% less energy for little extra time.

JSP needs nothing special for this: each combination is a candidate with its risk and its cost. With one million predictions, the vertices of the hull are the three precisions with fused attention, a batch of 256 and a 100 W cap, and either of the two 16-bit ones costs 15 times less than running the model the naive way (32 bits, one example at a time, no cap).

When does it start to matter? With few predictions training dominates, and it is the same for all 54. The point where inference catches up is $E_{\text{train}}/e_{\inf}$, around 300 thousand predictions with the best combination and barely 15 thousand with the naive one. Beyond that, how the model is run weighs more than having trained it.

### 5.3 Language models: size, fine-tuning, quantization and device

With language models the formula stays the same and the units change. Risk is in nats per token, and use is in tokens. I used Qwen2.5 (Qwen et al., 2024) with 0.5 and 1.5 billion parameters, either untouched or fine-tuned with LoRA (Hu et al., 2021) on 1,000 and 8,000 IMDb reviews, in three formats: 16 bits (bf16), 8 bits (int8; Dettmers et al., 2022) and 4 bits (nf4; Dettmers et al., 2023), the last two with bitsandbytes. Pretraining is not charged, because whoever downloads a model can no longer decide about that expense.

The first thing that stands out is that the energy per token depends more on how the model is used than on which model it is. Generating text for one conversation at a time costs between 140 and 380 times what it costs to read it, per token and counting only the GPU. Serving 16 conversations together makes generation 11 to 14 times cheaper. Chkir et al. (2026) find the same direction, 80 to 87% less when going from 1 to 8. Saying "I am going to generate a million tokens" is therefore not enough to declare the use; one also has to say how they will be served.

![Joules per token of an LLM when reading and when writing, separating GPU and CPU, in five configurations](figuras/en/fig4.svg)

**Figure 4.** Joules per token of Qwen2.5, with idle consumption included. Each panel has its own scale: reading and writing one at a time are hundreds of times apart. When writing on the GPU, the CPU accounts for about half of the energy or more.

The second was a correction to my own experiment. The first measurement only saw the GPU, like almost all the works cited here. When I added the CPU, it turned out to account for 46 to 76% of the energy when generating, and the earlier measurements had been too low by a factor of 2 to 4.5. I think this changes how published figures should be read (mine included): what was measured matters more than how refined the model that predicts it is.

With that in place, these are the findings:

- **Size is paid for through use.** If nothing is going to be generated, the large model without fine-tuning is free and beats the entire small family. The small one enters the hull as use grows, from a few tens of thousands of tokens with batches of 16.
- **Fine-tuning takes a while to pay off.** Its energy equals that of generating between 77 thousand and 920 thousand tokens in batches of 16, depending on the size of the model and how many reviews it saw (counting only the GPU).
- **The CPU competes.** Generating one at a time, the small model uses 4.76 J per token on the CPU and 4.89 on the GPU, a difference within the noise. With 16 at a time the GPU uses four times less, and when reading, 19 times less. With the same weights there is no number of tokens at which it pays to switch from one to the other; what decides is how the model is served.
- **int8 never enters the hull** if total energy is counted. When generating, it uses 2 to 2.8 times as much GPU energy as bf16, and its error is slightly higher. nf4 only saves energy with the large model and generating one at a time.

The int8 result clashes with Basta (2026), which places that same library among the most efficient options. That work compares against the model in 32 bits, mine in 16, and its models are larger, up to 14 billion parameters. That explains part of it; I do not know whether it explains all of it. What I can support is narrower: against 16 bits, with small models and on this card, int8 from bitsandbytes is not worth it. The accounting matters here too, because if one looks only at the dynamic energy of the GPU, int8 does enter the hull when generating one at a time: it uses little above idle, but it takes five times as long.

With LLMs, the mixture of the linear program stops being an abstraction. There is a wide space between the 0.5 and the 1.5 billion models, and with a budget that falls in the middle the gap reaches 0.118 nats per token, counting only the GPU. Sending 52% of the tokens to the small model and 48% to the large one closes it almost completely, and costs 3.3% more than the budget because both fine-tunings have to be paid for. That is a router, and the gap says in advance whether it is worth building.

### 5.4 Choosing an architecture without training it

Up to this point every candidate was trained and measured. When designing a language model from scratch that cannot be done: training all the candidates in order to pick the cheapest one means spending the budget several times over. The idea in this section is to predict the risk and the energy of architectures that do not exist, choose with JSP, and only then train what was chosen.

I trained 15 Llama-type models, from 0.8 to 25 million parameters, on 25, 75 and 200 million tokens of TinyStories (Eldan and Li, 2023; synthetic children's stories), and four more with shared attention heads (GQA). With them I fitted two things. One is a scaling law in the form of Hoffmann et al. (2022), which predicts the risk from the number of parameters N and of tokens D:

$$\hat r(N, D) = 0.554 + \frac{4.63}{N^{0.102}} + \frac{1.32\times10^5}{D^{0.706}}.$$

The other is the set of energy models from Section 4.3, with a per-step, per-layer term for training. On runs the fit has not seen, the risk is predicted with an error of 0.031 nats, the training energy with 3.7% and the energy of use with 5 to 8%. FLOPs alone are off by 30% in training and 66% in use.

With that, the choice can be simulated. For 45 combinations of use, regime and budget I compared what JSP picks with predicted values against what it picks with measured ones, and they agree in 31. Of the 14 failures, half picked something that fit and was worse, by 0.03 to 0.23 nats, and the other half went over budget, by 10% at most.

Then came the test I was interested in. JSP asked for runs that nobody had done, and I trained six, the largest with 85 million parameters, 3.4 times the maximum used to fit the law.

![Predicted against measured risk and training energy for six architectures](figuras/en/fig5.svg)

**Figure 5.** Six architectures predicted before training them. For r̂, almost all the points lie slightly above the diagonal: the law is somewhat pessimistic. For energy, counting only FLOPs overshoots by 56% for the 85M model.

The risk was predicted with a mean error of 0.023 nats and the training energy with 5.7%. With FLOPs alone the energy error is 20%, and they overcharge the largest model by 56%, so a choice based on them would have discarded it for an expense it does not have. The energy of use of four new architectures was predicted with an error of 3.6 to 7.1%, depending on the regime. Measuring the same architectures twice on different nights gives a variation of 5.8%, so a finer model could no longer be told apart from this one.

Did the choice get it right, then? Halfway. Of the two choices that can be checked, the one for 91 kJ turned out to be a vertex of the measured hull, but it used 91.6, and under a strict budget it misses by 0.7%. The one for 186 kJ ended up tied with its rival (a difference of 0.001 nats), both went over budget, and the rival was cheaper. What I take from this is that with an energy error of 4 to 7% one cannot choose right at the edge of the budget and has to leave a margin, and that the useful output is the group of tied architectures more than a single name.

**Shared heads.** GQA (Ainslie et al., 2023) is a good case for seeing how far each count goes. When generating with a long context (960 tokens) it lowers FLOPs by 7 to 10% and bytes by 62 to 85%, and the energy measured over two nights drops by 11 to 41% in the 8-layer models (in a 4-layer one there is almost no saving). FLOPs barely see it and bytes exaggerate it, because the number of operations and the CPU's work stay the same. With a short context the sign changes from one night to the other and there is no effect to report. In risk it costs between nothing and 0.009 nats. Chkir et al. (2026) find the same thing from another angle: going from 128 to 1,800 tokens, the energy per token rises 17 to 18% in two models without shared heads and 3.6% in one that shares them. Chen et al. (2025), counting FLOPs and memory, also recommend less attention when the context is long.

**What this law does not see.** It depends only on the number of parameters and of tokens, and at the same size it cannot tell a wide model from a deep one. Energy does charge for every layer, so if it is allowed to choose freely, JSP always goes for the shallowest option available. I had to limit the ratio of width to depth to what had been measured. Bian et al. and Sun et al. solve that with laws that do include shape, and it is the first thing worth borrowing from them.

## 6. How far to trust the choice

Everything above compares numbers that carry noise. The risk depends on which examples landed in validation and on the seed used for training, the energy changes between measurements, and future use is an assumption. If second place is one ten-thousandth away from first, announcing a winner is misleading.

**Ties.** All the models are evaluated on the same examples, so the difference between two of them can be estimated example by example, and its error is 3 to 5 times smaller than that of each risk taken separately. I consider a candidate tied with the winner when its JSP is within one standard error of that difference, and among those that tie I keep the cheapest. It is the modified rule of Yates et al. (2021), applied to the risk plus the price of the energy. It gives up a little risk on purpose, and Chen and Yang (2021) show that this kind of rule tends to predict worse than taking the minimum. I accept that because it is the stance of the criterion: if the difference cannot be told apart from noise, let energy decide.

One standard error is a tolerance and not a guarantee. To see how far it is from one, I computed the confidence set of Hansen et al. (2011), which contains the best model with 95% confidence. Without charging for energy, on IMDb the two coincide: four models tie, and they are the same four that cannot be ruled out. On smoking two tie, but fifteen cannot be ruled out.

**Repeating the choice.** I resampled the validation data a thousand times, together with the energy noise, and solved the complete problem each time.

![Percentage of resamples in which each model is the best one that fits in the budget, on smoking and on IMDb](figuras/en/fig6.svg)

**Figure 6.** How often each model has the lowest risk among those that fit in B, over 1,000 resamples. The energy moves too, by as much as it varied when the measurement was repeated, which is why 21 J models sometimes win with B = 20 J. Models that win less than 2% of the time are omitted.

On smoking, the single model that fit in the budget wins again only 28% of the time. μ moves as well, between 0.00009 and 0.00078 nats per J in the 90% interval, because the frontier is almost flat and the slope depends on which neighbors came up. On IMDb, with a more curved frontier, μ goes from 0.0016 to 0.0022. The hull holds up better than the winner: mlp52, the one JSP picks on smoking, appears on it 86% of the time, and the single model that fit, less than 1%.

Training with another seed moves the risk about as much as changing the validation sample, and in these data it did not alter any tie.

**Future use.** Bian et al. (2026) criticize Sardana et al. for requiring an estimate of how many tokens a model will generate over its whole life, and call it impractical. The criticism applies to me as well. My answer is that $N_{\inf}$ does not need to be known; it is enough to declare what is known about it and how serious it is to overshoot. Since the cost grows in a straight line with use, the three usual ways of handling the uncertainty reduce to the same linear program with a different number inside [Appendix B]: the mean, if the budget is soft; a high quantile, if it is hard; or a maximum, if there is a real cap. The difference is not small. On smoking, with a budget of 300 J and uncertain use, planning with the mean went over budget between 7 and 23% of the time, and switching to the 95% quantile cost, in the case I examined in detail, 0.003 nats.

## 7. Limitations

**A single machine.** It is a consumer card, in a desktop computer, with an operating system on top. The ratios between implementations may change in a data center, and the coefficients do not transfer.

**The language models are small.** The pretrained ones go up to 1.5 billion parameters, and the ones I trained up to 85 million, on a synthetic and easy corpus and with one seed per run. Optimizing large models is where I want to get with this, and nothing here shows that it works at that scale. Differences below 0.01 nats in Section 5.4 are not resolved.

**What was not measured.** RAM was left out, CPU power is an estimate made by the processor itself and was not checked with an electrical meter, and the energy of the LoRA fine-tunings only counts the GPU. The measurements in Section 5.1 were made with other programs open, and the same network came to use 40% more in another session. Comparisons are valid within a single session.

**What is asked of the user.** Each person declares B and $N_{\inf}$, and the criterion offers no protection against a badly set budget. I also assume that use does not depend on how good the model is, although it is reasonable to think that a better one would be used more (D'Ambrosia et al. do model this).

**The cost of searching is not deducted.** Training 100 candidates to save a few Joules on the chosen one can turn out very expensive if the model will be used little. For language models Section 5.4 helps, although fitting the law also cost 19 runs.

**Risk is not quality.** Nats measure how well a model predicts, and a language model can improve in nats without anyone noticing the difference when reading it. Putting a price on that is outside what I did.

## 8. Conclusion

With a declared energy budget, the model, the way to run it and the architecture can all be chosen with the same calculation, and the price of each Joule comes out of that budget. The result changes when energy is measured, because FLOPs do not see the memory, the batch, the power cap, or the CPU on the other side.

I would ask anyone who wants to use the criterion to report, along with the chosen model, the budget and the use they assumed (with its regime, not only the number), which parts of the machine they measured and whether they counted idle consumption, the interval of the price, the candidates that tied, and the gap. With that, someone with another budget can redo the choice without measuring again.

What I want to try next is a scaling law that can tell the shape of the model, and architectures in which the cost of context grows in a different way. Part of this also needs to be repeated on a card from another generation, because with only one I cannot separate what belongs to the criterion from what belongs to this computer.

---

## Appendix A. From FIC to JSP

The criterion began in 2025 as FIC (*FLOPs Information Criterion*). The idea was to imitate AIC and penalize, besides the parameters k, the FLOPs F:

$$\mathrm{FIC} = -2\log L + 5\Big[0.3\log F + 0.7\,\frac{F}{10^6}\Big] + 0.5\,k.$$

An audit turned up three problems. The first was the name, because FIC is already the *Focused Information Criterion* of Claeskens and Hjort (2003). The second was the 10⁶, an arbitrary constant. That divisor makes the weight of computation depend on the unit, and the winner too:

| | −2 log L | F | FIC with F in FLOPs | FIC with F in MFLOPs |
|---|---|---|---|---|
| A | 1000 | 10⁸ | 1377.6 | **1006.9** |
| B | 1300 | 10⁶ | **1324.2** | 1300.0 |

B wins if FLOPs are counted one by one, and A if they are counted in millions. The third was the parameter term: a network with a million parameters added half a million to the criterion, against an error in the thousands, so FIC ended up ranking models by size.

The first version of JSP removed the arbitrary weights and brought in the shadow price, but it still dragged along the 2k from AIC (which is superfluous on validation data) and a logarithm of the FLOPs (which carried no weight at all). The version in this paper comes entirely from the budget problem. FIC is still there as a limiting case: it is what remains if energy is assumed to be proportional to FLOPs, which is the worst-performing assumption of those I tried.

For a few months the criterion was called JIC (*Joule Information Criterion*). I changed it because JIC is already the *jump information criterion* (Xia and Qiu, 2015), and because the current version is no longer an information criterion: it does not penalize parameters, it puts a price on energy. JSP also abbreviates *job-shop scheduling problem*, which is an optimization problem and not a rule for choosing models, so the clash seemed acceptable to me.

## Appendix B. Proofs

There is a finite set of candidates with risk $\hat r_i$ and cost $C_i > 0$, and at least one satisfies $C_i \le B$.

**Proposition 1 (the price is the same with or without mixing).** Let $P = \min\{\hat r_i : C_i \le B\}$ and let LP be the value of the linear program. The dual function of both problems is $g(\mu) = \min_i\{\hat r_i + \mu C_i\} - \mu B$, and $\max_{\mu \ge 0} g(\mu) = \mathrm{LP} \le P$.

*Proof.* The dual of the linear program is $\max_{\mu\ge0,\nu}\ \nu - \mu B$ subject to $\nu \le \hat r_i + \mu C_i$ for all i. At the optimum $\nu = \min_i(\hat r_i + \mu C_i)$, which gives $g(\mu)$. Since the problem is feasible and bounded, strong duality holds, and the inequality with P is weak duality. ∎

The gap is $P - \mathrm{LP} \ge 0$. It is zero when some solution of the linear program puts all the weight on a single candidate, which happens if B equals the cost of a vertex of the hull or if the constraint is not active.

**Proposition 2 (price range).** Let $h_1,\dots,h_H$ be the vertices of the lower convex hull, ordered by increasing cost and decreasing risk, and let $s_j = (\hat r_{h_j} - \hat r_{h_{j+1}})/(C_{h_{j+1}} - C_{h_j})$ be the slopes between neighbors, in absolute value, with $s_0 = \infty$ and $s_H = 0$. Vertex $h_j$ minimizes JSP if and only if $s_j \le \mu \le s_{j-1}$. A candidate outside the hull is never the unique minimizer.

*Proof.* Beating $h_{j+1}$ is equivalent to $\mu \ge s_j$, and beating $h_{j-1}$ is equivalent to $\mu \le s_{j-1}$. The $s_j$ decrease by convexity, so beating both neighbors is enough to beat all the vertices. A point that is not a vertex lies, for any μ, level with one of them or above it. ∎

**Proposition 3 (price and budget).** If $C_{h_j} < B < C_{h_{j+1}}$, then $\mu = s_j$, and the two neighbors have the same JSP. If $B > C_{h_H}$, $\mu = 0$.

*Proof.* The value V(B) of the linear program is convex, nonincreasing and piecewise linear, with slopes $-s_j$, and the optimal multiplier satisfies $-\mu \in \partial V(B)$ (Boyd and Vandenberghe, 2004, Section 5.6). The tie follows from Proposition 2 with $\mu = s_j$. ∎

**Proposition 4 (crossover in use).** If $e_a \ne e_b$, two candidates cost the same at $N^* = (E_b - E_a)/(e_a - e_b)$, and for fixed positive μ they have the same JSP at $N^*_\mu = \big[(E_b - E_a) + (\hat r_b - \hat r_a)/\mu\big]/(e_a - e_b)$. If the value is not positive, one of the two wins for all $N_{\inf} > 0$.

*Proof.* Set the costs, or the JSP values, equal and solve for $N$. ∎

**Proposition 5 (units).** If the energy unit changes by a factor c, so that $C \to cC$ and $B \to cB$, μ is divided by c, and the JSP values, the ranking, the mixture weights and the gap do not change. If the risk unit changes by a factor, μ, JSP and the gap are multiplied by it, and the ranking and the weights do not change.

*Proof.* $\hat r + (\mu/c)(cC) = \hat r + \mu C$, and the constraint $\sum w_i\,cC_i \le cB$ is the same one. Multiplying the objective by a positive constant multiplies the dual by it and preserves the minimizers. ∎

**Proposition 6 (uncertain use).** Let N be random and independent of the choice, and let $C_w(N) = \sum_i w_i(E_i + N e_i)$ with $e_i \ge 0$. (a) Requiring $\mathbb E[C_w(N)] \le B$ gives the linear program evaluated at the mean of N. (b) Requiring $P(C_w(N) \le B) \ge 1 - \alpha$ gives the linear program evaluated at the quantile $q_{1-\alpha}$. (c) Requiring $C_w(N) \le B$ for every possible value gives the linear program evaluated at the maximum of N, if it exists.

*Proof.* (a) $C_w$ is linear in N. (b) If $\sum w_i e_i = 0$ the cost does not depend on N. If it is positive, $C_w(N) \le B$ is equivalent to $N \le N_w := (B - \sum w_i E_i)/\sum w_i e_i$, and $P(N \le N_w) \ge 1-\alpha$ is equivalent to $N_w \ge q_{1-\alpha}$, that is, to $C_w(q_{1-\alpha}) \le B$. (c) $C_w$ is nondecreasing in N. ∎

## Appendix C. Data, code and how to reproduce each result

The library is written in Python and installs from the repository, under the AGPL v3 license. The tables and figures can be rebuilt without a GPU from the data included there. The documents for each experiment contain the full setup, the limitations and the commands to measure again; they are in Spanish.

| Section | Document | Data | Script |
|---|---|---|---|
| 3 and Appendices A and B | `docs/i3_marco.md` | not applicable | `jsp/tests/` |
| 4.2 | `docs/i1_e3.md` | `pixilate/resultados/e3_*.csv` | `pixilate/e3_resumen.py` |
| 4.3 and 5.2 | `docs/i2_ejecucion.md` | `pixilate/resultados/i2_*` | `pixilate/i2_resumen.py` |
| 5.1 | `tutorial.ipynb` | `tutorial/eo/` | `articulo/tabla.py` |
| 5.3 | `docs/i5_llms.md`, `docs/i5b_cpu.md` | `pixilate/resultados/i5/`, `i5b/` | `pixilate/i5_resumen.py`, `i5b_resumen.py` |
| 5.4 | `docs/i6_arquitectura.md` | `pixilate/resultados/i6/` | `pixilate/i6_resumen.py`, `i6_eleccion.py` |
| 6 | `docs/i4_incertidumbre.md` | `pixilate/resultados/i4/` | `pixilate/i4_resumen.py` |
| Figures | this text | all of the above | `articulo/figuras.py` |

In this paper the risk is always in nats of cross-entropy. Documents I2, I3 and I4 and the data in `tutorial/eo/` use deviance, which is twice that, so the risks, μ and the gaps there are double what appears here. The literature search, with its queries and what was left unreviewed, is in `docs/literatura.md`.


## References

- Agarwal, A., Bartlett, P. L. and Duchi, J. C. (2012). Oracle inequalities for computationally adaptive model selection. arXiv:1208.0129.
- Ainslie, J., Lee-Thorp, J., de Jong, M. et al. (2023). GQA: training generalized multi-query Transformer models from multi-head checkpoints. arXiv:2305.13245.
- Akaike, H. (1974). A new look at the statistical model identification. *IEEE Transactions on Automatic Control*, 19(6), 716-723. doi:10.1109/TAC.1974.1100705
- Basta, P. (2026). Towards green AI: evaluating energy efficiency for quantized LLM inference. Thesis. arXiv:2610.17531.
- Bian, S., Yan, M. and Venkataraman, S. (2025). Scaling inference-efficient language models. *ICML*, PMLR 267. arXiv:2501.18107.
- Bian, S., Yu, T., Venkataraman, S. and Park, Y. (2026). Scaling laws meet model architecture: toward inference-efficient LLMs. *ICLR*. arXiv:2510.18245.
- Blier, L. and Ollivier, Y. (2018). The description length of deep learning models. *NeurIPS*. arXiv:1802.07044.
- Bornschein, J., Li, Y. and Hutter, M. (2022). Sequential learning of neural networks for prequential MDL. arXiv:2210.07931.
- Bornschein, J., Visin, F. and Osindero, S. (2020). Small data, big decisions: model selection in the small-data regime. arXiv:2009.12583.
- Boyd, S. and Vandenberghe, L. (2004). *Convex Optimization*. Cambridge University Press. doi:10.1017/CBO9780511804441
- Chen, Y., Wu, Y., Song, C. et al. (2025). Cost-optimal grouped-query attention for long-context modeling. *EMNLP*. doi:10.18653/v1/2025.emnlp-main.272
- Chen, Y. and Yang, Y. (2021). The one standard error rule for model selection: does it work? *Stats*, 4(4), 868-892. doi:10.3390/stats4040051
- Chkir, M., Danish, S. M., Höll, J. et al. (2026). Understanding the energy scaling of large language model inference across context lengths and attention architectures. arXiv:2608.25096 (preprint).
- Chung, J.-W., Wu, R., Ma, J. J. and Chowdhury, M. (2026). Where do the Joules go? Diagnosing inference energy consumption. arXiv:2601.22076 (preprint).
- Claeskens, G. and Hjort, N. L. (2003). The focused information criterion. *Journal of the American Statistical Association*, 98(464), 900-916. doi:10.1198/016214503000000819
- D'Ambrosia, S. H., Daniels, S. M., DeWeese, M. R. and Sahai, A. (2026). The thermodynamic costs of simple linear regression. *IEEE Journal on Selected Areas in Information Theory*. doi:10.1109/jsait.2026.3732971
- Dao, T., Fu, D. Y., Ermon, S., Rudra, A. et al. (2022). FlashAttention: fast and memory-efficient exact attention with IO-awareness. arXiv:2205.14135.
- Dawid, A. P. (1984). Present position and potential developments: some personal views. Statistical theory, the prequential approach. *Journal of the Royal Statistical Society A*, 147(2), 278. doi:10.2307/2981683
- Dettmers, T., Lewis, M., Belkada, Y. and Zettlemoyer, L. (2022). LLM.int8(): 8-bit matrix multiplication for Transformers at scale. arXiv:2208.07339.
- Dettmers, T., Pagnoni, A., Holtzman, A. and Zettlemoyer, L. (2023). QLoRA: efficient finetuning of quantized LLMs. arXiv:2305.14314.
- Eldan, R. and Li, Y. (2023). TinyStories: how small can language models be and still speak coherent English? arXiv:2305.07759.
- Finzi, M., Qiu, S., Jiang, Y. et al. (2026). From entropy to epiplexity: rethinking information for computationally bounded intelligence. arXiv:2601.03220 (preprint).
- Hansen, P. R., Lunde, A. and Nason, J. M. (2011). The model confidence set. *Econometrica*, 79(2), 453-497. doi:10.3982/ECTA5771
- Hoffmann, J., Borgeaud, S., Mensch, A. et al. (2022). Training compute-optimal large language models. arXiv:2203.15556.
- Horowitz, M. (2014). Computing's energy problem (and what we can do about it). *IEEE ISSCC Digest of Technical Papers*, 10-14. doi:10.1109/ISSCC.2014.6757323
- Hu, E. J., Shen, Y., Wallis, P. et al. (2021). LoRA: low-rank adaptation of large language models. arXiv:2106.09685.
- Hu, Q. J. et al. (2024). RouterBench: a benchmark for multi-LLM routing system. arXiv:2403.12031.
- Ignatov, D. (2026). A differential theory of quality-resource trade-offs for AI model selection: the multiresource frontier and its minimax price. arXiv:2611.23324 (preprint).
- Khosravi, H. and Huo, X. (2026). Which LLM for which work? Budgeted model allocation under uncertain evaluation. arXiv:2608.29560 (preprint).
- Kohyarnejadfard, I. and Reavie, V. (2026). Cost-aware benchmarking of local, global, and foundation models for time series forecasting. arXiv:2612.08361 (preprint).
- Levin, L. A. (1984). Randomness conservation inequalities; information and independence in mathematical theories. *Information and Control*, 61, 15-37. doi:10.1016/S0019-9958(84)80060-1
- Maas, A. L., Daly, R. E., Pham, P. T. et al. (2011). Learning word vectors for sentiment analysis. *ACL-HLT*, 142-150. <https://aclanthology.org/P11-1015>
- McDonald, J. et al. (2022). Great power, great responsibility: recommendations for reducing energy for training language models. arXiv:2205.09646.
- Moussa, J. E. (2023). Model selection in atomistic simulation. *The Journal of Chemical Physics*, 158(13), 134103. doi:10.1063/5.0142248
- Niu, C., Sencer, B., Zhang, W. et al. (2026). The token-energy law of LLM decode. arXiv:2610.28576 (preprint).
- Pizzini Cavagna, H., Proia, A., Cesarini, D. et al. (2026). The SIMPLE law for energy cost of LLM inference. arXiv:2611.03330 (preprint).
- Provost, F. and Fawcett, T. (2001). Robust classification for imprecise environments. *Machine Learning*, 42(3), 203-231. doi:10.1023/A:1007601015854
- Qwen, Yang, A., Yang, B. et al. (2024). Qwen2.5 technical report. arXiv:2412.15115.
- Rissanen, J. (1984). Universal coding, information, prediction, and estimation. *IEEE Transactions on Information Theory*, 30(4), 629-636. doi:10.1109/TIT.1984.1056936
- Sanh, V., Debut, L., Chaumond, J. and Wolf, T. (2019). DistilBERT, a distilled version of BERT: smaller, faster, cheaper and lighter. arXiv:1910.01108.
- Sardana, N., Portes, J., Doubov, S. et al. (2024). Beyond Chinchilla-optimal: accounting for inference in language model scaling laws. *ICML*, PMLR 235. arXiv:2401.00448.
- Sun, L., Jiang, J., Ding, Y. et al. (2026). Hardware co-design scaling laws via roofline modelling for on-device LLMs. arXiv:2602.10377 (preprint).
- Tian, Z., Krishna Kumar, A. P., Krishnakumar, H. et al. (2025). Attentions under the microscope: a comparative study of resource utilization for variants of self-attention. arXiv:2507.07247 (preprint).
- Turc, I., Chang, M.-W., Lee, K. and Toutanova, K. (2019). Well-read students learn better: on the importance of pre-training compact models. arXiv:1908.08962.
- Vartziotis, T., Kosteli, R., Vartziotis, E. et al. (2026). From tokens to watt-hours: analytical energy estimation for LLM inference on modern GPUs. arXiv:2607.26571 (preprint).
- Wan, X., Zhu, S., Cai, J. et al. (2026). The shadow price of reasoning: economic perspective on optimal budget allocation for LLMs. *ICML*, PMLR 306. arXiv:2606.03092.
- Xia, Z. and Qiu, P. (2015). Jump information criterion for statistical inference in estimating discontinuous curves. *Biometrika*, 102(2), 397-408. doi:10.1093/biomet/asv018
- Yang, H., Zhu, Y. and Liu, J. (2019). ECC: platform-independent energy-constrained deep neural network compression via a bilinear regression model. *CVPR*, 11198-11207. doi:10.1109/CVPR.2019.01146
- Yates, L. A., Richards, S. A. and Brook, B. W. (2021). Parsimonious model selection using information theory: a modified selection rule. *Ecology*, 102(10), e03475. doi:10.1002/ecy.3475
- Yun, L., Zhuang, Y., Fu, Y. et al. (2024). Toward inference-optimal mixture-of-expert large language models. arXiv:2404.02852.
- Zou, H., Hastie, T. and Tibshirani, R. (2007). On the "degrees of freedom" of the lasso. *The Annals of Statistics*, 35(5), 2173-2192. doi:10.1214/009053607000000127
- Zoubeirou a Mayaki, M. (2026). The energy consumption of Transformer fine-tuning: a roofline-inspired scaling model. arXiv:2606.23546 (preprint).
