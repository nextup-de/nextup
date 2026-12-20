// The two hidden inputs every per-person members form posts: the company and the person.
export function MemberIds({ slug, id }: { slug: string; id: string }) {
  return (
    <>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="userId" value={id} />
    </>
  );
}
