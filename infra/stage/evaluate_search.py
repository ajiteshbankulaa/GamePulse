"""Run inside the analyst container with stdin. No live data or generation."""
from analysis import GUIDE
import main
from unittest.mock import patch
from time import monotonic

questions=[
    ("What does churn mean?", "Return risk"),
    ("Why isn't today counted in D7?", "Retention"),
    ("How often do players reconnect?", "Frequency"),
    ("What are the coin sinks?", "Economy"),
    ("How long do players stay?", "Time spent"),
    ("How do I compare treatments?", "Experiments"),
    ("How accurate are the probabilities?", "Model validation"),
]


def evaluate():
    ranks=[]
    start=monotonic()
    for question,target in questions:
        docs,mode=main.retrieve(question,list(GUIDE.items()))
        names=[d["source"] for d in docs]
        ranks.append(names.index(target)+1 if target in names else 0)
    print(mode, "ranks",ranks,"hit@3",sum(0<r<=3 for r in ranks),"/",len(ranks),
          "MRR",round(sum(1/r for r in ranks if r)/len(ranks),3),
          "seconds",round(monotonic()-start,2))
    return mode


with patch.object(main,"model",side_effect=OSError):
    assert evaluate()=="keyword"
assert evaluate()=="hybrid"
