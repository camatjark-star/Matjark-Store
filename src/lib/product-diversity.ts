type CatalogProduct = { vendor_id: string | null; category_id?: string | null };

export function diversifyProducts<T extends CatalogProduct>(products: T[], limit: number): T[] {
  const remaining = [...products];
  const selected: T[] = [];

  while (remaining.length && selected.length < limit) {
    let bestIndex = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index];
      let score = 0;

      for (let distance = 1; distance <= Math.min(3, selected.length); distance += 1) {
        const previous = selected[selected.length - distance];
        const recencyWeight = 4 - distance;
        if (candidate.vendor_id === previous.vendor_id) score += recencyWeight * 4;
        if (candidate.category_id && candidate.category_id === previous.category_id) score += recencyWeight * 3;
      }

      score += selected.filter((product) => product.vendor_id === candidate.vendor_id).length * 0.25;
      if (candidate.category_id) {
        score += selected.filter((product) => product.category_id === candidate.category_id).length * 0.15;
      }

      if (score < bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    }

    selected.push(remaining.splice(bestIndex, 1)[0]);
  }

  return selected;
}
