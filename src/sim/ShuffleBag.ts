/**
 * Anti-repeat ShuffleBag.
 * Guarantees every item in a pool is visited once in random order before any
 * item repeats, and avoids immediate boundary repeats across reshuffles.
 */
export class ShuffleBag<T> {
  private items: T[];
  private bag: T[] = [];
  private lastDrawn: T | undefined;
  private rng: () => number;

  constructor(items: readonly T[], rng: () => number = Math.random) {
    this.items = [...items];
    this.rng = rng;
    this.refill();
  }

  private refill(): void {
    this.bag = [...this.items];
    for (let i = this.bag.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = this.bag[i];
      this.bag[i] = this.bag[j];
      this.bag[j] = tmp;
    }
    // Avoid immediate repeat across bag boundary when pool has > 1 item
    if (
      this.bag.length > 1 &&
      this.lastDrawn !== undefined &&
      this.bag[this.bag.length - 1] === this.lastDrawn
    ) {
      const swapIdx = Math.floor(this.rng() * (this.bag.length - 1));
      const last = this.bag.length - 1;
      const tmp = this.bag[last];
      this.bag[last] = this.bag[swapIdx];
      this.bag[swapIdx] = tmp;
    }
  }

  next(): T | undefined {
    if (this.items.length === 0) return undefined;
    if (this.bag.length === 0) {
      this.refill();
    }
    const item = this.bag.pop();
    this.lastDrawn = item;
    return item;
  }

  reset(): void {
    this.lastDrawn = undefined;
    this.refill();
  }

  get size(): number {
    return this.items.length;
  }
}
