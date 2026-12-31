"""One-time model setup. No workspace mounts, keys, published ports or prompts."""
from pathlib import Path
import re
import subprocess
import time
import uuid

here=Path(__file__).parent
image=re.search(r"image: (ollama/ollama:[^\s]+)", (here/"compose.yaml").read_text())[1]
name="pulse-model-install-"+uuid.uuid4().hex[:10]


def docker(*args):
    subprocess.run(["docker",*args], check=True)


if __name__=="__main__":
    docker("volume","create","gpstage_models")
    docker("run","--rm","-d","--name",name,"-v","gpstage_models:/root/.ollama",image)
    try:
        for _ in range(30):
            if subprocess.run(["docker","exec",name,"ollama","list"],capture_output=True).returncode==0:
                break
            time.sleep(1)
        for model in ("all-minilm:22m","qwen2.5:1.5b"):
            docker("exec",name,"ollama","pull",model)
        docker("exec",name,"ollama","list")
    finally:
        docker("stop",name)
