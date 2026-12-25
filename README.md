# dsh-translateConveniently

A Chinese ↔ English translation page for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). It adds a **Translate / 中英互译** entry to the left sidebar and opens a side-by-side workspace in the main column, so your conversation stays one click away.

## Features

- **Auto direction.** Paste Chinese or English; the page detects the language and answers in the other one. The direction control can also pin `中 → 英` or `英 → 中`. Text already in the target language is called out instead of being sent.
- **Model-first translation.** Translates with the same model your conversation uses (the default route of `agentDefaultModel`, at the model's lowest reasoning effort). Results are labelled **Translated by the model**. When no model route is available, the Host falls back to the DSH `translator` service with its anonymous Bing route, labelled **Machine translation**. If neither is available the page says so plainly.
- **Senses for single words.** A word or short phrase with several common meanings comes back as two to four numbered senses with short usage cues; a sentence or paragraph gets exactly one natural translation.
- **Enter to translate.** `Enter` translates, `Shift + Enter` inserts a new line, and an `Enter` that commits an IME candidate types as usual.
- **Listen.** Any pane that contains English gets a **Listen** button that reads the English aloud with the system speech engine (en-US, then en-GB). A mixed passage reads only its English parts. Press the same button again to stop; no audio leaves the machine.
- **Clear.** One click empties the input and both panes and cancels a request that is still running. Saved history is untouched.
- **History.** The newest 200 successful translations are kept on this machine and listed under the page. Click a row to reopen that pair; **Clear history** removes the list after one confirming click.
- **Optional auto-translate.** Off by default. When switched on, translation runs about a second after typing stops and immediately on **Translate** or `Enter`. The choice is remembered in the browser.

## Install

Once listed in the plugin market, install it from there. Directly from this repository:

```sh
dsh plugin --profile <profile> add github:Kathris612/dsh-translateConveniently
```

In DSH Desktop, open **Plugins → Add plugin** and enter `github:Kathris612/dsh-translateConveniently`.

Requires DSH `^0.2.3-alpha.2 || >=0.3.0-rc.5 <0.4.0-0` (tested on 0.3.0-rc.5) and Node `>=22.13.0`. The plugin is plain JavaScript with no runtime dependencies and no build step.

## Usage

1. Open **Translate** in the left sidebar.
2. Paste text, pick a direction (or leave **Auto**), and press `Enter` or **Translate**.
3. Use **Listen**, **Copy**, or **Clear** on the panes. Reopen an earlier pair from **History** at the bottom of the page.

## Data and privacy

- History lives only on this machine at `$DSH_HOME/data/dsh-translateconveniently/history.json` (`~/.dsh/data/...` by default), capped at the newest 200 entries. It stores the source text, the translation, the detected/target languages, the direction and a timestamp.
- The page talks only to one same-origin DSH route. The browser never contacts a third-party origin directly.
- Model translation sends the text to the model provider configured in DSH and is billed to your account as a model request. The Bing fallback sends the text to the Microsoft Edge translation endpoint and needs no account or key.
- Read-aloud uses the operating system's speech engine; no audio is uploaded.
- Deactivating the plugin removes the sidebar entry and the page; the saved history file stays in place and is reused when the plugin is enabled again.

## Limits and troubleshooting

- **"The translation service is not mounted"** means the profile has neither a usable `llm` model route nor the optional DSH `translator` service. Sign in to a model provider or enable a translation-capable bundle.
- **No Listen button** means the browser exposes no system speech engine, or that pane contains no English.
- One translation holds up to 4000 characters; split longer documents by hand.
- Automatic translation is off by default because each run is one model call.

## License

MIT © 2026 Kathris612.
