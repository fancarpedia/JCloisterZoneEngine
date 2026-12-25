import { type Bucket, SMALL_SIZE, Valued, addToBucket, equals, hashCode } from "./equality.js";
import { Option } from "./Option.js";
import { Seq } from "./Seq.js";
import { List, Vector } from "./SeqTypes.js";

/** Hash -> ascending positions. Shared by sets whose elements are the same at every indexed
 *  position; a set ignores positions at or past its own size (as the index of a Map). */
interface HashIndex {
  readonly buckets: globalThis.Map<number, Bucket>;
  /** Number of leading positions indexed. */
  size: number;
}

/** The position of the value among the first `n` items, or -1. */
function findIn<T>(items: readonly T[], n: number, index: HashIndex | null, value: T, h: number): number {
  if (index === null) {
    for (let i = 0; i < n; i++) {
      const v = items[i];
      if (v === value || (hashCode(v) === h && equals(v, value))) return i;
    }
    return -1;
  }
  const bucket = index.buckets.get(h);
  if (bucket === undefined) return -1;
  if (typeof bucket === "number") return bucket < n && equals(items[bucket], value) ? bucket : -1;
  for (const i of bucket) {
    if (i >= n) break; // indexed by a longer set that shares the index
    if (equals(items[i], value)) return i;
  }
  return -1;
}

function indexItems(items: readonly unknown[]): HashIndex {
  const buckets = new globalThis.Map<number, Bucket>();
  for (let i = 0; i < items.length; i++) addToBucket(buckets, hashCode(items[i]), i);
  return { buckets, size: items.length };
}

/**
 * Persistent set with value-equality elements. Insertion-ordered (Vavr HashSet
 * iterates in hash order; we keep insertion order for determinism). Copy-on-write.
 */
export abstract class Set<T> implements Iterable<T>, Valued {
  protected readonly items: readonly T[];
  private index: HashIndex | null = null;

  constructor(items: readonly T[]) {
    this.items = items;
  }

  protected abstract rebuild(items: readonly T[]): Set<T>;
  abstract get stringName(): string;

  /** The index, or null for a small set that has none: it is searched one by one. */
  private getIndex(): HashIndex | null {
    if (this.index === null && this.items.length > SMALL_SIZE) this.index = indexItems(this.items);
    return this.index;
  }

  private indexOf(value: T): number {
    return findIn(this.items, this.items.length, this.getIndex(), value, hashCode(value));
  }

  size(): number {
    return this.items.length;
  }
  length(): number {
    return this.items.length;
  }
  isEmpty(): boolean {
    return this.items.length === 0;
  }
  nonEmpty(): boolean {
    return this.items.length > 0;
  }
  contains(value: T): boolean {
    return this.indexOf(value) >= 0;
  }

  add(value: T): Set<T> {
    return this.addAll([value]);
  }
  /** One pass with a single mutable copy of the items for the whole batch. Added elements keep
   *  the other positions, so the new set extends this set's index in place, unless another set
   *  already extended it (the new set then gets its own). Returns `this` when nothing is added. */
  addAll(values: Iterable<T>): Set<T> {
    let items: readonly T[] = this.items;
    let index = this.getIndex();
    let added: T[] | null = null;
    for (const v of values) {
      const h = hashCode(v);
      if (findIn(items, items.length, index, v, h) >= 0) continue;
      if (added === null) {
        added = this.items.slice();
        items = added;
        if (index !== null && index.size !== added.length) index = indexItems(added);
      }
      added.push(v);
      if (index !== null) {
        addToBucket(index.buckets, h, added.length - 1);
        index.size++;
      } else if (added.length > SMALL_SIZE) {
        index = indexItems(added);
      }
    }
    if (added === null) return this;
    const result = this.rebuild(added);
    result.index = index;
    return result;
  }
  union(other: Set<T>): Set<T> {
    return this.addAll(other);
  }
  remove(value: T): Set<T> {
    const i = this.indexOf(value);
    if (i < 0) return this;
    const arr = this.items.slice();
    arr.splice(i, 1);
    return this.rebuild(arr);
  }
  removeAll(values: Iterable<T>): Set<T> {
    let result: Set<T> = this;
    for (const v of values) result = result.remove(v);
    return result;
  }
  diff(other: Set<T>): Set<T> {
    return this.rebuild(this.items.filter((v) => !other.contains(v)));
  }
  intersect(other: Set<T>): Set<T> {
    return this.rebuild(this.items.filter((v) => other.contains(v)));
  }

  head(): T {
    if (this.isEmpty()) throw new Error("head of empty set");
    return this.items[0];
  }
  headOption(): Option<T> {
    return this.isEmpty() ? Option.none<T>() : Option.some(this.items[0]);
  }
  find(pred: (v: T) => boolean): Option<T> {
    for (const v of this.items) if (pred(v)) return Option.some(v);
    return Option.none<T>();
  }
  exists(pred: (v: T) => boolean): boolean {
    return this.items.some((v) => pred(v));
  }
  forAll(pred: (v: T) => boolean): boolean {
    return this.items.every((v) => pred(v));
  }
  count(pred: (v: T) => boolean): number {
    let c = 0;
    for (const v of this.items) if (pred(v)) c++;
    return c;
  }

  map<R>(fn: (v: T) => R): Set<R> {
    return HashSet.ofAll(this.items.map((v) => fn(v)));
  }
  flatMap<R>(fn: (v: T) => Iterable<R>): Set<R> {
    const out: R[] = [];
    for (const v of this.items) for (const r of fn(v)) out.push(r);
    return HashSet.ofAll(out);
  }
  filter(pred: (v: T) => boolean): Set<T> {
    return this.rebuild(this.items.filter((v) => pred(v)));
  }
  filterNot(pred: (v: T) => boolean): Set<T> {
    return this.rebuild(this.items.filter((v) => !pred(v)));
  }
  forEach(fn: (v: T) => void): void {
    for (const v of this.items) fn(v);
  }
  foldLeft<R>(zero: R, fn: (acc: R, v: T) => R): R {
    let acc = zero;
    for (const v of this.items) acc = fn(acc, v);
    return acc;
  }

  toArray(): T[] {
    return this.items.slice();
  }
  toList(): List<T> {
    return new List(this.items.slice());
  }
  toVector(): Vector<T> {
    return new Vector(this.items.slice());
  }
  toSeq(): Seq<T> {
    return new Vector(this.items.slice());
  }
  mkString(sep = "", prefix = "", suffix = ""): string {
    return prefix + this.items.map((v) => String(v)).join(sep) + suffix;
  }

  [Symbol.iterator](): Iterator<T> {
    return this.items[Symbol.iterator]();
  }
  iterator(): Iterator<T> & Iterable<T> {
    const it = this.items[Symbol.iterator]();
    return {
      next: () => it.next(),
      [Symbol.iterator]() {
        return this;
      },
    };
  }

  equals(other: unknown): boolean {
    if (this === other) return true;
    if (!(other instanceof Set)) return false;
    if (other.items.length !== this.items.length) return false;
    for (const v of this.items) if (!other.contains(v)) return false;
    return true;
  }
  hashCode(): number {
    let h = 0;
    for (const v of this.items) h = (h + hashCode(v)) | 0; // order-independent
    return h;
  }
  toString(): string {
    return `${this.stringName}(${this.items.map((v) => String(v)).join(", ")})`;
  }
}

export class HashSet<T> extends Set<T> {
  protected rebuild(items: readonly T[]): Set<T> {
    return new HashSet<T>(items);
  }
  get stringName(): string {
    return "HashSet";
  }
  static empty<T>(): HashSet<T> {
    return new HashSet<T>([]);
  }
  static of<T>(...items: T[]): HashSet<T> {
    return HashSet.ofAll(items);
  }
  static ofAll<T>(items: Iterable<T>): HashSet<T> {
    return HashSet.empty<T>().addAll(items) as HashSet<T>;
  }
}
