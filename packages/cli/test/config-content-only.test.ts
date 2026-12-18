import { describe, expect, test } from "bun:test"
import { Effect, Exit } from "effect"
import { configSources } from "../src/server-process"

const run = (env: Record<string, string | undefined>) => Effect.runPromiseExit(configSources(env))

describe("server config sources", () => {
  test("content-only makes inline content the only config and instruction authority", async () => {
    const exit = await run({
      OPENCODE_CONFIG_CONTENT_ONLY: "1",
      OPENCODE_CONFIG_CONTENT: '{"model":"example/model"}',
      OPENCODE_CONFIG_DIR: "/managed/config",
      OPENCODE_CONFIG: "/ignored/opencode.json",
    })
    expect(Exit.isSuccess(exit)).toBe(true)
    if (!Exit.isSuccess(exit)) return
    expect(exit.value).toEqual({
      config: {
        directory: "/managed/config",
        project: false,
        global: false,
        system: false,
        claude: false,
        content: '{"model":"example/model"}',
      },
      instructions: { claude: false },
    })
  })

  test("content-only without content fails at startup", async () => {
    for (const content of [undefined, "", "   "]) {
      const exit = await run({ OPENCODE_CONFIG_CONTENT_ONLY: "true", OPENCODE_CONFIG_CONTENT: content })
      expect(Exit.isFailure(exit)).toBe(true)
    }
  })

  test("without content-only every discovery source stays enabled", async () => {
    const exit = await run({ OPENCODE_CONFIG_CONTENT: "{}", OPENCODE_CONFIG: "/explicit.json" })
    expect(Exit.isSuccess(exit)).toBe(true)
    if (!Exit.isSuccess(exit)) return
    expect(exit.value.config).toEqual({
      directory: undefined,
      project: true,
      claude: true,
      file: "/explicit.json",
      content: "{}",
    })
    expect(exit.value.instructions).toEqual({ claude: true })
  })
})
