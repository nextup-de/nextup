// The raise page with the demo script: the demo controls fill the sample idea and its answers, the coach
// gives its prepared replies, then publish it (features/demo/idea-script.ts).
import { getT } from "@/i18n/server";
import { DemoRaise } from "@/components/demo/DemoRaise";
export async function generateMetadata() {
  return { title: (await getT())("demo.titleRaise") };
}
export default function DemoRaisePage() {
  return <DemoRaise />;
}
