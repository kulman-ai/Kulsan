import { Button } from "@/components/ui/button"

const pillars = [
  {
    title: "Empower",
    description: "Help every collaborator make better use of artificial intelligence.",
  },
  {
    title: "Connect",
    description: "Build a shared and structured organizational knowledge base.",
  },
  {
    title: "Orchestrate",
    description: "Coordinate people, knowledge, AI agents and business systems.",
  },
]

const nodeClass = "grid min-h-14 place-items-center rounded-md border border-border bg-background px-2 py-3 text-center text-sm font-medium text-foreground"
const connectorClass = "mx-auto h-5 w-px bg-foreground/30"

export function HomeFallback() {
  return (
    <div lang="en" className="bg-background text-foreground">
      <section aria-labelledby="home-title" className="border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-24 sm:px-10 sm:py-32 lg:py-40">
          <p className="flex items-center gap-3 text-sm font-semibold tracking-widest">
            <span aria-hidden="true" className="h-0.5 w-8 shrink-0 bg-primary" />
            THE COMPANY BRAIN
          </p>
          <h1 id="home-title" className="mt-7 font-heading text-4xl font-semibold leading-tight tracking-tight sm:text-6xl lg:text-7xl">
            <span className="inline-block">One for all</span>{" "}
            <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
              <span className="font-mono text-primary">{"</>"}</span> All for one
            </span>
          </h1>
          <p className="mt-8 max-w-2xl text-xl font-medium leading-snug sm:text-3xl">
            From individual intelligence to collective intelligence.
          </p>
          <p className="mt-4 max-w-xl text-base leading-relaxed sm:text-lg">
            Empower your people. Connect your knowledge. Orchestrate your organization.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-14 text-xl font-bold focus-visible:ring-primary">
              <a href="#explore-kulsan">Explore KULSAN</a>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-14 whitespace-normal border-border bg-background text-foreground shadow-none focus-visible:ring-primary">
              <a href="#our-approach">Discover our approach</a>
            </Button>
          </div>
        </div>
      </section>

      <section id="explore-kulsan" aria-labelledby="pillars-title" className="scroll-mt-24 border-b border-border">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:px-10 sm:py-24">
          <h2 id="pillars-title" className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Enterprise intelligence infrastructure
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed sm:text-lg">
            KULSAN is designed to connect people, organizational knowledge, AI agents and business systems around three objectives.
          </p>
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {pillars.map(({ title, description }) => (
              <li key={title} className="rounded-md border border-border bg-secondary p-6 text-secondary-foreground sm:p-8">
                <div aria-hidden="true" className="mb-6 h-0.5 w-7 bg-primary" />
                <h3 className="font-heading text-2xl font-semibold">{title}</h3>
                <p className="mt-3 leading-relaxed">{description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="our-approach" aria-labelledby="approach-title" className="scroll-mt-24 bg-secondary text-secondary-foreground">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-20 sm:px-10 sm:py-24 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="approach-title" className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Our approach
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed sm:text-lg">
              Bring the people who make decisions, the knowledge they rely on, and the systems that carry out their work into one shared structure.
            </p>
          </div>
          <figure className="rounded-md border border-border bg-background p-4 text-foreground sm:p-8">
            <figcaption className="sr-only">
              Organizational architecture. KULSAN connects People, Knowledge, AI Agents and Business Systems.
            </figcaption>
            <div aria-hidden="true">
              <div className="grid grid-cols-2 gap-3">
                <div className={nodeClass}>People</div>
                <div className={nodeClass}>Knowledge</div>
              </div>
              <div className="mx-auto grid w-1/2 grid-cols-2">
                <div className="h-5 border-b border-l border-foreground/30" />
                <div className="h-5 border-b border-r border-foreground/30" />
              </div>
              <div className={connectorClass} />
              <div className="mx-auto grid min-h-16 w-1/2 place-items-center rounded-md border border-primary bg-accent px-2 font-heading text-lg font-bold tracking-widest text-accent-foreground">
                KULSAN
              </div>
              <div className={connectorClass} />
              <div className="mx-auto grid w-1/2 grid-cols-2">
                <div className="h-5 border-l border-t border-foreground/30" />
                <div className="h-5 border-r border-t border-foreground/30" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className={nodeClass}>AI Agents</div>
                <div className={nodeClass}>Business Systems</div>
              </div>
            </div>
          </figure>
        </div>
      </section>
    </div>
  )
}
