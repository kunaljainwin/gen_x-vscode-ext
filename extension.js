// GenX VS Code Extension (JavaScript Version)
const vscode = require('vscode');

const BASE_URL = "https://homoiothermal-nonrhyming-billye.ngrok-free.dev";
let extContext = null;
const supported_languages = ["javascript"];
let genxEnabled = true;
let session_id = Math.floor(Math.random() * 1_000_000).toString();

/* -------------------------------------------------------
   ENABLE / DISABLE CHECK
--------------------------------------------------------*/
function isEnabled() {
    if (genxEnabled) return true;

    // only show once to avoid spam; you can remove/comment this if unwanted
    vscode.window.showInformationMessage(
        "GenX is disabled — enable GenX from status bar 🔴"
    );
    return false;
}

/* -------------------------------------------------------
   BACKEND CALL
   - Accepts prefix (string), fullText (string), and either
     a vscode.Position or numeric cursor offset.
--------------------------------------------------------*/
async function getSuggestionFromBackend(prefix, fullText, cursor) {
    try {
        // compute numeric offset if Position provided
        let cursor_offset = null;
        if (typeof cursor === "number") {
            cursor_offset = cursor;
        } else if (cursor && typeof cursor === "object" && typeof cursor.line === "number") {
            // can't compute offset without a document, so caller should pass numeric offset
            // but we accept position-like objects with an 'offset' property too
            if (cursor.offset && typeof cursor.offset === "number") {
                cursor_offset = cursor.offset;
            } else {
                // last-resort: send null so backend can still work
                cursor_offset = null;
            }
        } else {
            cursor_offset = null;
        }

        const body = {
            session_id,
            file_content: fullText,
            cursor_offset
        };

        // Use global fetch (Node >=18 in VS Code) — if unavailable, user must polyfill or use node-fetch
        const res = await fetch(`${BASE_URL}/copilot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });

        if (!res.ok) {
            console.error("GenX backend returned non-OK status:", res.status, res.statusText);
            return null;
        }

        const data = await res.json();

        if (data && data.context) {
            // store in extension context if needed
            try { extContext.backendContext = data.context; } catch (e) {}
        }

        console.log("GenX -> prefix:", prefix);
        console.log("GenX -> response:", data && data.response ? data.response : "<no response>");

        return data && data.response ? data.response : null;
    } catch (e) {
        console.error("GenX backend error:", e);
        return null;
    }
}

/* -------------------------------------------------------
   SMART PREFIX
--------------------------------------------------------*/
function getSmartPrefix(document, position) {
    let prefix = "";
    let lineNum = position.line;

    while (lineNum >= 0) {
        let lineText = document.lineAt(lineNum).text;
        if (lineText.trim().length === 0) break;
        prefix = lineText + "\n" + prefix;
        lineNum--;
    }
    return prefix.trim();
}

/* -------------------------------------------------------
   EXTRACT CODE FROM BACKEND
--------------------------------------------------------*/
function extractCode(response) {
    if (!response || typeof response !== "string") return "";

    for (const lang of supported_languages) {
        const regex = new RegExp("```" + lang + "[\\s\\S]*?```", "g");
        const matches = response.match(regex);
        if (matches) {
            return matches
                .map(block =>
                    block
                        .replace(new RegExp("^```" + lang), "")
                        .replace(/```$/, "")
                        .trim()
                )
                .join("\n");
        }
    }

    // fallback: if response looks like a single-line suggestion, return it
    return response.trim();
}

/* -------------------------------------------------------
   STATUS BAR
--------------------------------------------------------*/
let genxStatusBar = null;

function createGenxStatusBar(ctx) {
    genxStatusBar = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        1000
    );

    updateGenxStatusBar(genxEnabled);

    genxStatusBar.command = "genx.toggle";
    genxStatusBar.show();
    ctx.subscriptions.push(genxStatusBar);
}

function updateGenxStatusBar(state) {
    genxEnabled = !!state;
    if (!genxStatusBar) return;
    if (genxEnabled) {
        genxStatusBar.text = "🟢 GenX Active";
        genxStatusBar.tooltip = "GenX AI is active. Click to disable.";
    } else {
        genxStatusBar.text = "🔴 GenX Disabled";
        genxStatusBar.tooltip = "GenX AI is disabled. Click to enable.";
    }
}

/* -------------------------------------------------------
   EXTENSION ACTIVATION
--------------------------------------------------------*/
function activate(context) {
    console.log("GenX Activated (JS Version)");
    extContext = context;

    // Register Code Actions (Complete with GenX)
    context.subscriptions.push(
        vscode.languages.registerCodeActionsProvider("javascript", {
            async provideCodeActions(document, range) {
                if (!isEnabled()) return [];

                try {
                    const selectedText = document.getText(range);
                    // compute a proper cursor offset for the range end
                    const offset = document.offsetAt(range.end);

                    const gen = ""// await getSuggestionFromBackend(selectedText, document.getText(), offset);

                    const fix = new vscode.CodeAction(
                        "Complete with GenX",
                        vscode.CodeActionKind.QuickFix
                    );

                    fix.edit = new vscode.WorkspaceEdit();
                    fix.edit.replace(document.uri, range, gen || "");
                    return [fix];
                } catch (e) {
                    console.error("provideCodeActions error:", e);
                    return [];
                }
            }
        })
    );

    // Inline Ghost Completion (No Debounce)
    context.subscriptions.push(
        vscode.languages.registerInlineCompletionItemProvider(
            { pattern: "**" },
            {
                async provideInlineCompletionItems(document, position) {
                    try {
                        if (!isEnabled()) return [];

                        const fullText = document.getText();
                        const prefix = getSmartPrefix(document, position);
                        const offset = document.offsetAt(position);

                        // quick validation: don't call backend on empty/very short prefixes
                        if (!prefix || prefix.trim().length < 1) return [];

                         let suggestion ="Test"// await getSuggestionFromBackend(prefix, fullText, offset);
                        if (!suggestion) return [];

                        // suggestion = extractCode(suggestion);

                        if (!suggestion) return [];``

                        const item = new vscode.InlineCompletionItem(
                            suggestion,
                            new vscode.Range(position, position)
                        );

                        return [item];
                    } catch (e) {
                        console.error("provideInlineCompletionItems error:", e);
                        return [];
                    }
                }
            }
        )
    );

    // Status bar
    createGenxStatusBar(context);

    const toggleCmd = vscode.commands.registerCommand("genx.toggle", () => {
        updateGenxStatusBar(!genxEnabled);
        vscode.window.showInformationMessage(
            genxEnabled ? "GenX Enabled" : "GenX Disabled"
        );
    });

    context.subscriptions.push(toggleCmd);

    console.log("GenX: All features loaded");
}

/* -------------------------------------------------------
   DEACTIVATE
--------------------------------------------------------*/
function deactivate() {
    // nothing special for now
}

module.exports = { activate, deactivate };
