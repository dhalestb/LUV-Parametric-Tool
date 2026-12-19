import AppNav from "@/components/AppNav";

export default function MiamiWorkspaceReview() {
  return (
    <main className="flex h-dvh flex-col gap-3 bg-black p-4">
      <AppNav />
      <iframe className="min-h-0 w-full flex-1 border-0" title="Miami workspace alternatives"
        src="/miami-workspace-review/views/index.html" />
    </main>
  );
}
