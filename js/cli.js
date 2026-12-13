const IZINLI = /^(set [a-z0-9_]+ = [A-Za-z0-9_.,+\- ]{1,64}|feature -?[A-Z0-9_]+|beeper -?[A-Z0-9_]+|beacon -?[A-Z0-9_]+|aux( \d+){7}|map [A-Z0-9]{8}|(rate)?profile [0-5]|rxfail \d+ [ahs]( \d+)?)$/;
const ATLA = /^(#.*|save.*|exit.*|batch (start|end))?$/;

export function cliCoz(metin) {
  const komut = [], hata = [];
  metin.split('\n').forEach((ham, i) => {
    const s = ham.trim().replace(/\s+/g, ' ').replace(/^set (\S+?) ?= ?/, 'set $1 = ');
    if (ATLA.test(s)) return;
    if (IZINLI.test(s)) komut.push(s); else hata.push(`${i + 1}. satır: "${s.slice(0, 50)}" desteklenmiyor`);
  });
  return { komut, hata };
}
export const setler = komut => Object.fromEntries(komut.map(k => /^set (\S+) = (.*)$/.exec(k)).filter(Boolean).map(m => [m[1], m[2]]));
export const metne = d => Object.entries(d).map(([k, v]) => `set ${k} = ${v}`).join('\n');
