// Porteiro do site (Cloudflare Pages Functions): roda no servidor da Cloudflare ANTES de cada arquivo ser
// entregue. Segunda camada de proteção, atrás do Cloudflare Access (login com Google):
//   1. confere a "carteirinha" (JWT) que o Access põe em cada pedido: assinatura RS256 com as chaves públicas
//      do time, aud = a aplicação do WESTSUP, iss = o time, validade. Sem carteirinha válida: 403.
//      Assim, mesmo que alguém ache um endereço sem Access (ex.: uma prévia *.pages.dev), não entra.
//   2. nunca entrega as pastas de desenvolvimento (testes, ferramentas, este código).
//   3. /api/eu diz quem está logado e se é administrador (para o menu do site).
// Configuração (Pages > Settings > Variables and Secrets), feita pela dona do site:
//   ACCESS_TEAM_DOMAIN  ex.: https://westsup.cloudflareaccess.com
//   ACCESS_AUD          "Application Audience (AUD) Tag" da aplicação no Access
//   ADMIN_EMAILS        e-mails dos administradores, separados por vírgula
// Enquanto ACCESS_TEAM_DOMAIN e ACCESS_AUD não existirem, o site abre sem conferir (para não sair do ar
// durante a configuração) e /api/eu avisa que a proteção está desligada.

const BLOQUEADOS = /^\/(testes|ferramentas|functions|node_modules|\.git)(\/|$)|^\/(README\.md|package(-lock)?\.json|\.gitignore)$/i;

let chaves = { url: "", ate: 0, porKid: new Map() };

const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const json = (s) => JSON.parse(new TextDecoder().decode(b64url(s)));

async function chave(time, kid) {
  const url = time.replace(/\/+$/, "") + "/cdn-cgi/access/certs";
  if (chaves.url !== url || Date.now() > chaves.ate || !chaves.porKid.has(kid)) {
    const r = await fetch(url, { cf: { cacheTtl: 300 } });
    if (!r.ok) throw new Error("não consegui ler as chaves do Access");
    const { keys } = await r.json();
    const porKid = new Map();
    for (const k of keys || []) {
      if (k.kty !== "RSA") continue;
      porKid.set(k.kid, await crypto.subtle.importKey("jwk", { kty: k.kty, n: k.n, e: k.e, alg: "RS256", ext: true },
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]));
    }
    chaves = { url, ate: Date.now() + 5 * 60 * 1000, porKid };
  }
  return chaves.porKid.get(kid);
}

/** Confere o JWT do Access. Retorna as informações (email...) ou lança erro. */
async function conferir(token, time, aud) {
  const partes = (token || "").split(".");
  if (partes.length !== 3) throw new Error("sem login");
  const [h, p, s] = partes;
  const cab = json(h), dados = json(p);
  if (cab.alg !== "RS256") throw new Error("algoritmo inesperado");
  const k = await chave(time, cab.kid);
  if (!k) throw new Error("chave desconhecida");
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", k, b64url(s), new TextEncoder().encode(h + "." + p));
  if (!ok) throw new Error("assinatura inválida");
  const agora = Math.floor(Date.now() / 1000);
  const auds = Array.isArray(dados.aud) ? dados.aud : [dados.aud];
  if (!auds.includes(aud)) throw new Error("aplicação errada");
  if (dados.iss !== time.replace(/\/+$/, "")) throw new Error("emissor errado");
  if (!(dados.exp > agora - 30)) throw new Error("login vencido");
  if (dados.nbf && dados.nbf > agora + 30) throw new Error("login ainda não vale");
  return dados;
}

const resposta = (status, texto) => new Response(texto, {
  status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
});

export async function onRequest(ctx) {
  const { request, env, next } = ctx;
  const url = new URL(request.url);
  if (BLOQUEADOS.test(url.pathname)) return resposta(404, "Não encontrado");
  const time = env.ACCESS_TEAM_DOMAIN, aud = env.ACCESS_AUD;
  const ligado = Boolean(time && aud);
  let quem = null;
  if (ligado) {
    try {
      quem = await conferir(request.headers.get("Cf-Access-Jwt-Assertion"), time, aud);
    } catch (e) {
      return resposta(403, "Acesso negado: entre com a sua conta Google autorizada. (" + e.message + ")");
    }
  }
  if (url.pathname === "/api/eu") {
    const admins = String(env.ADMIN_EMAILS || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
    const email = quem && quem.email ? String(quem.email).toLowerCase() : null;
    return new Response(JSON.stringify({ protecao: ligado, email, admin: Boolean(email && admins.includes(email)) }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return next();
}
