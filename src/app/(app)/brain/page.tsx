import type { Metadata } from "next";
import { chooseModels } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ModelPicker } from "@/components/model-picker";
import { requireUser } from "@/lib/auth";
import { getChoices, keyInUse, listModels } from "@/lib/models";

export const metadata: Metadata = { title: "Tarsi's brain" };

export default async function BrainPage(props: PageProps<"/brain">) {
  const user = await requireUser();
  const saved = (await props.searchParams).saved === "1";
  const key = keyInUse();
  const models = await listModels();
  const chosen = getChoices(user.id);
  return (
    <>
      <h1>Tarsi&apos;s brain</h1>
      <p className="lead">Choose which AI model reads your papers and which one answers your questions.</p>
      {key !== "opencode" && (
        <p className="fact tone-butter">
          {key === "anthropic"
            ? "The app is using an Anthropic key now, so it always uses Claude. Put an OpenCode key in the .env.local file and restart the app to use the models below."
            : "There is no key yet. Put your OpenCode key after OPENCODE_API_KEY= in the .env.local file and restart the app. You can already choose below."}
        </p>
      )}
      {models.length === 0 ? (
        <p className="card">The list of models could not be loaded. Check the internet and open this page again.</p>
      ) : (
        <section className="card">
          <ActionForm action={chooseModels} submit="Save my choice" busy="Saving…" className="stack">
            <ModelPicker
              name="papers"
              label="For reading papers"
              hint="Only models that can open both PDFs and photos are listed here."
              models={models.filter((m) => m.readsPapers)}
              chosen={chosen.papers}
            />
            <ModelPicker name="ask" label="For answering questions" hint="Any model can do this." models={models} chosen={chosen.ask} />
          </ActionForm>
          {saved && (
            <p className="saved" role="status">
              Saved. Tarsi uses these from now on.
            </p>
          )}
        </section>
      )}
      <section className="card">
        <h2>Go or pay as you go?</h2>
        <p>
          <strong>OpenCode Go</strong> is a monthly plan. OpenCode says it is made for coding apps and that it watches for unusual use. This app is not a coding app, so OpenCode could decide to stop it.
        </p>
        <p>
          <strong>Pay as you go</strong> takes a small amount from your OpenCode balance each time. The price per paper is our rough guess for a paper of a few pages.
        </p>
      </section>
    </>
  );
}
