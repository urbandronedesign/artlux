// What is kept beside an object, as in a WeakMap: no copy, no save and no comparison sees it, and it goes when the object goes.
// Not a WeakMap, for what is made anew in each image: V8 follows its entries only while everything stands still, so with a whole image behind them the large clean-up stopped the picture for 40 ms and more, every few seconds. This way it is 5.
class Itself { constructor(o: object) { return o; } }
export interface Aside<K extends object, V> { get(k: K): V | undefined; set(k: K, v: V): void }
export function aside<K extends object, V>(): Aside<K, V> {
  /** A private field on an object that is there already. */
  class Tag extends Itself {
    #v: V;
    constructor(o: K, v: V) { super(o); this.#v = v; }
    static has(o: object): boolean { return #v in o; }
    static get(o: object): V { return (o as Tag).#v; }
    static set(o: object, v: V): void { (o as Tag).#v = v; }
  }
  const closed = new WeakMap<K, V>();   // a frozen object may take no new field
  return {
    get: k => (Tag.has(k) ? Tag.get(k) : closed.get(k)),
    set: (k, v) => { if (Tag.has(k)) Tag.set(k, v); else if (Object.isExtensible(k)) new Tag(k, v); else closed.set(k, v); },
  };
}
