export type Root = HTMLElement & { cells?: HTMLElement[] };

/**
 * Range les photos. Cette fonction est aussi écrite telle quelle dans la page, juste après la galerie (Grid.astro) :
 * les rangées sont prêtes avant le premier affichage, donc rien ne saute. Elle ne doit rien utiliser d'extérieur.
 * level : 0 grand, 1 moyen, 2 petit.
 */
export function layGallery(root: Root, level: number) {
  const phone = innerWidth < 760;
  const cells = (root.cells ??= Array.from(root.children) as HTMLElement[]);
  // une image seule et très haute (capture d'une page entière) serait minuscule à la hauteur des autres
  const tall = cells.length === 1 && +cells[0].style.getPropertyValue('--r') < 0.5 ? 2.2 : 1;
  const height = tall * (phone ? [250, 165, 84][level] : [Math.min(430, innerHeight * 0.56), Math.max(170, Math.min(290, innerHeight * 0.36)), 130][level]);
  const wide = root.clientWidth / height;
  const rows: HTMLElement[][] = [];
  let row: HTMLElement[] = [], sum = 0;
  cells.forEach((cell) => {
    const r = +cell.style.getPropertyValue('--r');
    // on passe à la ligne dès que c'est plus près de la hauteur visée
    if (row.length && sum + r > wide && wide - sum <= sum + r - wide) { rows.push(row); row = []; sum = 0; }
    row.push(cell);
    sum += r;
  });
  if (row.length) rows.push(row);
  root.dataset.lv = String(level);
  root.replaceChildren(...rows.map((list, i) => {
    const line = document.createElement('div');
    line.className = 'gr';
    line.append(...list);
    // la dernière rangée n'est pas étirée
    if (i === rows.length - 1 && wide - sum > 0.05) {
      const rest = document.createElement('i');
      rest.style.flex = `${(wide - sum) * 100} 1 0`;
      line.append(rest);
    }
    return line;
  }));
}
