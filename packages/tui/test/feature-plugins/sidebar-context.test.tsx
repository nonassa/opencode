/** @jsxImportSource @opentui/solid */
import { expect, test } from "bun:test"
import { RGBA } from "@opentui/core"
import { testRender } from "@opentui/solid"
import type { Context } from "@opencode/plugin/tui/context"
import { SidebarContext } from "../../src/feature-plugins/sidebar/context"

function context(options?: { cost?: number; tokens?: number }) {
  const color = RGBA.fromInts(200, 200, 200)
  return {
    theme: { text: { base: color, muted: color } },
    data: {
      session: {
        get: () => ({ location: { directory: "/workspace" } }),
        cost: () => options?.cost ?? 0,
        message: {
          list: () =>
            options?.tokens
              ? [
                  {
                    id: "message",
                    type: "assistant",
                    model: { providerID: "provider", id: "model" },
                    tokens: {
                      input: options.tokens,
                      output: 0,
                      reasoning: 0,
                      cache: { read: 0, write: 0 },
                    },
                  },
                ]
              : [],
        },
      },
      location: {
        model: { list: () => [] },
      },
    },
  } as unknown as Context
}

test("sidebar omits context before usage is available", async () => {
  const app = await testRender(() => <SidebarContext context={context()} sessionID="session" />, {
    width: 42,
    height: 8,
  })

  try {
    await app.renderOnce()
    expect(app.captureCharFrame()).not.toContain("Context")
    expect(app.captureCharFrame()).not.toContain("Not measured")
  } finally {
    app.renderer.destroy()
  }
})

test("sidebar shows available context usage", async () => {
  const app = await testRender(() => <SidebarContext context={context({ tokens: 1234 })} sessionID="session" />, {
    width: 42,
    height: 8,
  })

  try {
    await app.renderOnce()
    expect(app.captureCharFrame()).toContain("Context")
    expect(app.captureCharFrame()).toContain("1,234 tokens")
  } finally {
    app.renderer.destroy()
  }
})

test("sidebar shows token count without percentage or spend", async () => {
  const color = RGBA.fromInts(200, 200, 200)
  const makeCtx = (opts: {
    input: number
    cacheRead: number
    cost: number
    subagentCost: number
  }) =>
    ({
      theme: { text: { base: color, muted: color } },
      data: {
        session: {
          get: () => ({ location: { directory: "/workspace" }, cost: opts.cost }),
          cost: () => opts.cost + opts.subagentCost,
          message: {
            list: () => [
              {
                id: "m1",
                type: "assistant",
                model: { providerID: "opencode", id: "deepseek-v4.1-flash" },
                tokens: {
                  input: opts.input,
                  output: 50,
                  reasoning: 0,
                  cache: { read: opts.cacheRead, write: 0 },
                },
              },
            ],
          },
        },
        location: {
          model: {
            list: () => [
              {
                providerID: "opencode",
                id: "deepseek-v4.1-flash",
                limit: { context: 128_000 },
                cost: [{ input: 0.12, output: 0.48, cache: { read: 0.0024, write: 0 } }],
              },
            ],
          },
        },
      },
    }) as unknown as Context

  const app = await testRender(
    () => (
      <SidebarContext
        context={makeCtx({ input: 100, cacheRead: 99_900, cost: 0.12, subagentCost: 0.45 })}
        sessionID="s2"
      />
    ),
    { width: 42, height: 10 },
  )
  try {
    await app.renderOnce()
    const frame = app.captureCharFrame()
    expect(frame).toContain("Context")
    expect(frame).toContain("100,050 tokens")
    expect(frame).not.toContain("used")
    expect(frame).not.toContain("spent")
    expect(frame).not.toContain("subagents")
    expect(frame).not.toContain("%")
    expect(frame).not.toContain("$")
  } finally {
    app.renderer.destroy()
  }
})