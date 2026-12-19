import fs from "node:fs/promises"
import path from "node:path"
import { expect } from "bun:test"
import { Config } from "@opencode/schema/config"
import { Effect, Schema } from "effect"
import { HttpServer } from "effect/http"
import { tmpdir } from "../../core/test/fixture/tmpdir"
import { it } from "../../core/test/lib/effect"
import { ServerProcess } from "../src/process"

// The embedded content-only launch: only the inline document may reach the requested directory's config.
it.live("global and project discovery off leaves only inline config", () =>
  Effect.gen(function* () {
    const tmp = yield* Effect.acquireDisposable(Effect.promise(() => tmpdir("opencode-config-content-only-")))
    const global = path.join(tmp.path, "global")
    const project = path.join(tmp.path, "project")
    yield* Effect.promise(() =>
      Promise.all([
        fs.mkdir(global, { recursive: true }),
        fs.mkdir(path.join(project, ".opencode"), { recursive: true }),
      ]),
    )
    yield* Effect.promise(() =>
      Promise.all([
        fs.writeFile(path.join(global, "opencode.json"), JSON.stringify({ model: "global/model" })),
        fs.writeFile(path.join(project, "opencode.json"), JSON.stringify({ model: "project/model" })),
        fs.writeFile(path.join(project, ".opencode", "opencode.json"), JSON.stringify({ model: "dot/model" })),
      ]),
    )
    const server = yield* ServerProcess.start<never, never>({
      hostname: "127.0.0.1",
      port: 0,
      password: "secret",
      app: { version: "test-version" },
      database: { path: ":memory:" },
      config: {
        directory: global,
        project: false,
        global: false,
        system: false,
        claude: false,
        content: JSON.stringify({ model: "inline/model" }),
      },
      fs: { filewatcher: false },
      models: { fetch: false },
    })
    const url = new URL("/api/config", HttpServer.formatAddress(server.address))
    url.searchParams.set("location[directory]", project)
    const response = yield* Effect.promise(() =>
      fetch(url, { headers: { authorization: `Basic ${btoa("opencode:secret")}` } }),
    )
    const entries = Schema.decodeUnknownSync(Schema.Array(Config.Entry))(yield* Effect.promise(() => response.json()))

    expect(response.status).toBe(200)
    const documents = entries.filter((entry): entry is Config.Document => entry.type === "document")
    expect(
      documents.map((document) =>
        document.info.model
          ? { providerID: String(document.info.model.providerID), model: String(document.info.model.model) }
          : undefined,
      ),
    ).toEqual([{ providerID: "inline", model: "model" }])
    expect(entries.some((entry) => entry.type === "directory")).toBe(false)
  }),
)
