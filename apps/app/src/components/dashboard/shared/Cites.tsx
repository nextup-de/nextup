/** The numbers of the sources a sentence rests on, each a link to the list `to`. */
export function Cites({ ns, to, className }: { ns: readonly number[]; to: string; className: string }) {
  return ns.map((n) => <a key={n} href={"#" + to} className={className}>{n}</a>);
}
