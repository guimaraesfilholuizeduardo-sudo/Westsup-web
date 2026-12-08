"""Divide o WESTSUP de arquivo único nas seções originais (por caminho)."""
import re, sys
def secoes(caminho):
    linhas = open(caminho, encoding="utf-8").read().split("\n")
    marc = []
    for i in range(len(linhas)-2):
        if linhas[i].startswith("# ====") and linhas[i+2].startswith("# ====") and re.match(r"# [\w/]+\.py$", linhas[i+1]):
            marc.append((i, linhas[i+1][2:]))
    out = {}
    for k,(i,nome) in enumerate(marc):
        fim = marc[k+1][0] if k+1 < len(marc) else len(linhas)
        out[nome] = (i+1, fim, "\n".join(linhas[i:fim]))
    return out
if __name__ == "__main__":
    for n,(a,b,_) in secoes(sys.argv[1]).items(): print(f"{a:6} {b:6} {b-a:6} {n}")
