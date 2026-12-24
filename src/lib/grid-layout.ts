export type Root = HTMLElement & { cells?: HTMLElement[] };
/** list : numéros des photos de la rangée ; rest : vide laissé à droite (dernière rangée), en formats */
export type Row = { list: number[]; rest: number };
/** w : largeur visée d'une rangée, en formats (largeur ÷ hauteur) cumulés ; gk : part de l'écart normal entre les photos */
export type Size = { w: number; gk: number };

/**
 * Une galerie : ses tailles, ses rangées, son rangement. Cette fonction est aussi écrite telle quelle dans la page, juste après
 * les photos (Grid.astro) : les rangées sont prêtes avant le premier affichage, donc rien ne saute. Elle ne doit rien utiliser d'extérieur.
 */
export function gallery(root: Root) {
  const cells = (root.cells ??= Array.from(root.children) as HTMLElement[]);
  const ratios = cells.map((c) => +c.style.getPropertyValue('--r'));

  /** Tailles possibles, de la plus grande à la plus petite ; base : celle de l'arrivée sur la page. */
  const sizes = (): { list: Size[]; base: number } => {
    const phone = innerWidth < 760, usual = Math.max(170, Math.min(290, innerHeight * 0.36)), base = phone ? 0 : 1;
    // une image seule et très haute (capture d'une page entière) serait minuscule à la hauteur des autres
    const tall = cells.length === 1 && ratios[0] < 0.5 ? 2.2 : 1;
    const heights = phone ? [250, 122, 84, 63] : [Math.min(430, innerHeight * 0.56), usual, usual * 0.67, usual * 0.45, usual * 0.3];
    const w = heights.map((h) => root.clientWidth / (h * tall));
    // D'une taille à l'autre, le nombre de photos 3:2 par rangée doit changer, sinon le geste ne ferait rien sur elles
    const count = (x: number) => Math.max(1, Math.round(x / 1.5));
    if (cells.length > 1) {
      for (let k = base + 1; k < w.length; k++) if (count(w[k]) <= count(w[k - 1])) w[k] = (count(w[k - 1]) + 1) * 1.5;
    }
    // petite fenêtre : pas de taille au-dessus, une seule photo remplirait l'écran
    const skip = base && (cells.length > 1 ? count(w[0]) >= count(w[1]) : w[0] >= w[1]) ? 1 : 0;
    return { list: w.slice(skip).map((x) => ({ w: x, gk: Math.sqrt(Math.min(1, w[base] / x)) })), base: base - skip };
  };

  /** On passe à la ligne dès que c'est plus près de la largeur visée. */
  const rows = (w: number): Row[] => {
    const out: Row[] = [];
    let list: number[] = [], sum = 0;
    ratios.forEach((r, i) => {
      if (list.length && sum + r > w && w - sum <= sum + r - w) { out.push({ list, rest: 0 }); list = []; sum = 0; }
      list.push(i);
      sum += r;
    });
    if (list.length) out.push({ list, rest: w - sum > 0.05 ? w - sum : 0 }); // la dernière rangée n'est pas étirée
    return out;
  };

  /** Range les photos dans la page, à la taille demandée. */
  const lay = (level?: number) => {
    const { list, base } = sizes(), n = Math.min(level ?? base, list.length - 1);
    let box = root.firstElementChild as HTMLElement;
    if (!box.classList.contains('gs')) {
      box = document.createElement('div');
      box.className = 'gs';
      root.replaceChildren(box);
    }
    root.dataset.lv = String(n);
    root.style.setProperty('--gk', list[n].gk.toFixed(3));
    box.replaceChildren(...rows(list[n].w).map((row) => {
      const line = document.createElement('div');
      line.className = 'gr';
      line.append(...row.list.map((i) => cells[i]));
      if (row.rest) {
        const rest = document.createElement('i');
        rest.style.flex = `${row.rest * 100} 1 0`;
        line.append(rest);
      }
      return line;
    }));
    return n;
  };

  return { cells, ratios, sizes, rows, lay };
}
