// GenX VS Code Extension (cpp Version)
// All features implemented without TypeScript types

const vscode = require('vscode');

const BASE_URL = "https://homoiothermal-nonrhyming-billye.ngrok-free.dev";
let context = []
const supported_languages = ['javascript']; //, 'c', 'java', 'python', 'javascript', 'ts', 'go', 'rust'
const supported_language = 'javascript';

let genxEnabled = true; // define BEFORE use
let session_id = Math.random()*1000000
function isEnabled() {
    if (genxEnabled) {
        return genxEnabled
    } else {
        vscode.window.showInformationMessage("Genx is disabled, Enable Genx from status bar 🔴 ")
    }
    return false
}
/* -------------------------------------------------------
   BACKEND CALL FOR GHOST TEXT
--------------------------------------------------------*/
async function getSuggestionFromBackend(prefix,fullText,cursor) {
    vscode.window.showInformationMessage('Requested');
    const final_prompt = `
You are an IDE code completion engine.

TASK:
Predict the next very small continuation of the given code.
Your output MUST be extremely short and never exceed a few tokens.

STRICT RULES:
- Do NOT generate full functions, classes, or multi-line blocks unless the prefix clearly requires it.
- Do NOT rewrite or repeat the user's existing code.
- Do NOT add boilerplate.
- Do NOT add comments or explanations.
- Only output the next tiny continuation a developer would type.
- Prefer single-line suggestions.
- Use minimal characters.
- Continue EXACTLY from the final cursor position.

Return ONLY the continuation. No quotes. No wrappers.

CODE:
${prefix}
`;


    let requestBody1 = {
        model: "qwen2.5-coder:7b",
        prompt: final_prompt,
        stream: false
    };
    let requestBody2 = {
          "session_id":session_id,
            "file_content":fullText,
            "cursor_offset":cursor
    };

    try {
        // const res = await fetch(`${BASE_URL}/api/generate`, {
        //     method: "POST",
        //     headers: { "Content-Type": "application/json" },
        //     body: JSON.stringify(requestBody)
        // });
        const res = await fetch(`${BASE_URL}/copilot`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(requestBody2)
        });

        const data = await res.json();

        context = data.context;

        console.log("prefix:", prefix);
        console.log("gen:", data.response);

        vscode.window.showInformationMessage('Got the response',);

        return data.response;
    } catch (e) {
        console.log("Backend error:", e);
        vscode.window.showInformationMessage('Fatgya');
        return null;
    }
}

/* -------------------------------------------------------
   SMART PREFIX CAPTURE (Option B — SAFE & RELIABLE)
--------------------------------------------------------*/
function getSmartPrefix(document, position) {
    let prefix = "";
    let lineNum = position.line;

    while (lineNum >= 0) {
        let lineText = document.lineAt(lineNum).text.trim();

        if (lineText.length === 0) break; // stop at empty line

        prefix = lineText + "\n" + prefix;
        lineNum--;
    }

    return prefix.trim();
}
function isValidPrefix(prefix) {
    if (!prefix) return false;

    const trimmed = prefix.trim();

    // Too short → skip (avoid noise)
    if (trimmed.length < 2) return false;

    // Pure punctuation → skip
    if (/^[;{}\]\)]$/.test(trimmed)) return false;

    // Only whitespace → no
    if (/^\s+$/.test(prefix)) return false;

    // In comment line → avoid API call
    // if (/^\s*\/\//.test(prefix)) return false;
    // if (/^\s*#/.test(prefix)) return false; // Python, shell

    // Inside a multi-line comment start
    if (prefix.includes("/*") && !prefix.includes("*/")) return false;

    // Inside string literal (partial strings)
    let quoteCount = (prefix.match(/["']/g) || []).length;
    if (quoteCount % 2 === 1) return false;

    // Very long prefixes → probably irrelevant
    if (prefix.length > 5000) return false;

    return true;
}

// async function getSuggestionFromBackend(prefix) {
//     if (!isValidPrefix(prefix))
//         return

//     vscode.window.showInformationMessage('Requested');
//     const final_prompt = prefix || `You are an expert code completion engine.

// Given an incomplete piece of code, continue it naturally by predicting the next tokens exactly as a developer would write them. 
// Your output must be the most likely continuation of the code, without explanations, comments, or surrounding quotes.

// Rules:
// - Continue from the last line or partial token in the user's input.
// - Follow the existing language style, indentation, and conventions.
// - Do NOT rewrite or modify existing code.
// - Do NOT explain anything.
// - Only output the raw continuation text.
// - If the user wrote a variable, function, class, or expression, complete it logically.
// - Keep the suggestion short and useful, like professional IDE autocompletion (e.g., GitHub Copilot).

// Now continue this code:${prefix}
// .`
//     let requestBody = {
//         "model": "qwen2.5-coder:7b",
//         "prompt": final_prompt,
//         "stream": false
//     }
//     try {
//         const res = await fetch(`${BASE_URL}/api/generate`, {
//             method: "POST",
//             headers: { "Content-Type": "application/json" },
//             body: JSON.stringify(requestBody)
//         });

//         const data = await res.json();
//         context = data.context
//         console.log("code :", prefix)
//         console.log("genCode :", data.response)
//         vscode.window.showInformationMessage('Got the response');
//         return data.response;  // return text that should appear in ghost-text
//     } catch (e) {
//         console.log("Backend error:", e);
//         return null;
//     }
// }
/* Ghost Text [E] */
function extractCode(response) {
    for (const lang of supported_languages) {
        const regex = new RegExp("```" + lang + "[\\s\\S]*?```", "g");
        const matches = response.match(regex);
        if (matches) {
            return matches.map(block => block.replace(new RegExp("```" + lang), '').replace(/```/, '').trim()).join('\n');
        }
    }
    return ""; // no supported code block found
}

/* Status bar management [S]*/
let genxStatusBar;

function createGenxStatusBar(context) {
    // Priority > 100 means it appears BEFORE Copilot
    genxStatusBar = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        1000
    );

    updateGenxStatusBar(genxEnabled);

    genxStatusBar.command = "genx.toggle";
    genxStatusBar.show();

    context.subscriptions.push(genxStatusBar);
}

function updateGenxStatusBar(isEnabled) {
    genxEnabled = isEnabled;

    if (isEnabled) {
        genxStatusBar.text = "🟢 GenX Active";
        genxStatusBar.tooltip = "GenX AI is active. Click to disable.";
    } else {
        genxStatusBar.text = "🔴 GenX Disabled";
        genxStatusBar.tooltip = "GenX AI is disabled. Click to enable.";
    }
}
/* Status bar management [E]*/
function activate(context) {
    console.log('GenX Extension Activated (JS Version)');

    // 1. Command Registration
    // const disposable = vscode.commands.registerCommand('genx.helloGenx', () => {
    //     vscode.window.showInformationMessage('Hello from GenX (JS)!');
    // });
    // context.subscriptions.push(disposable);

    // 2. Completion Provider
    // supported_languages.forEach((lang) => {
    //     context.subscriptions.push(
    //         vscode.languages.registerCompletionItemProvider({ scheme: 'file', language: lang }, {

    //             provideCompletionItems(document, position) {
    //                 if (!isEnabled()) return;
    //                 const item = new vscode.CompletionItem('genxSuggest');
    //                 item.insertText = "console.log('GenX suggestion');";
    //                 return [item];
    //             }
    //         })
    //     );
    // })

    // 3. Hover Provider
    // supported_languages.forEach((lang)=>{
    //         context.subscriptions.push(
    //     vscode.languages.registerHoverProvider(lang, {
    //         provideHover(document, position) {
    //             if (!isEnabled()) return;
    //             return new vscode.Hover('GenX Hover Information');
    //         }
    //     })
    // );
    // })

    // 4. Diagnostics Provider
    // const diagCollection = vscode.languages.createDiagnosticCollection('genx');
    // context.subscriptions.push(diagCollection);

    // vscode.workspace.onDidOpenTextDocument((doc) => {
    //     const diag = new vscode.Diagnostic(
    //         new vscode.Range(0, 0, 0, 5),
    //         'GenX Warning: Something might be wrong',
    //         vscode.DiagnosticSeverity.Warning
    //     );
    //     diagCollection.set(doc.uri, [diag]);
    // });

    // 5. Code Actions
    // supported_languages.forEach((lang) => {
        context.subscriptions.push(
            vscode.languages.registerCodeActionsProvider(supported_language, {
                async provideCodeActions(document, range, ctx) {
                    if (!isEnabled()) return;
                    const fix = new vscode.CodeAction('Complete with GenX', vscode.CodeActionKind.CompletionItem);

                    fix.edit = new vscode.WorkspaceEdit();

                    const genCode = await getSuggestionFromBackend(range.text)
                    fix.edit.replace(document.uri, range, genCode);
                    return [fix];
                }
            })
        );
    // })
    //     context.subscriptions.push(
    //     vscode.languages.registerCodeActionsProvider('cpp', {
    //         provideCodeActions(document, range, ctx) {
    //             const fix = new vscode.CodeAction('Optimize with GenX',vscode.CodeActionKind.Refactor);

    //             fix.edit = new vscode.WorkspaceEdit();

    // 			const genCode =  await getReplacementFromBackend(range.text);
    //             fix.edit.replace(document.uri, range,genCode);
    //             return [fix];
    //         }
    //     })
    // );
    // 6. Document Formatting Provider
    // supported_languages.forEach((lang)=>{
    //         context.subscriptions.push(
    //     vscode.languages.registerDocumentFormattingEditProvider(lang, {
    //         provideDocumentFormattingEdits(document) {
    //             if (!isEnabled()) return;
    //             return [vscode.TextEdit.insert(new vscode.Position(0, 0), '// formatted by GenX (JS)\n')];
    //         }
    //     })
    // );
    // })

    // 7. Definition Provider
    // supported_languages.forEach((lang)=>{
    //         context.subscriptions.push(
    //     vscode.languages.registerDefinitionProvider(lang, {
    //         provideDefinition(document, position) {
    //             return new vscode.Location(document.uri, new vscode.Position(0, 0));
    //         }
    //     })
    // );
    // })

    // 8. Status Bar Item
    // CREATE TOGGLE BUTTON IN STATUS BAR
    createGenxStatusBar(context);

    // REGISTER TOGGLE COMMAND
    const toggle = vscode.commands.registerCommand("genx.toggle", () => {
        updateGenxStatusBar(!genxEnabled);
        vscode.window.showInformationMessage(
            genxEnabled ? "GenX Enabled" : "GenX Disabled"
        );
    });

    context.subscriptions.push(toggle);

    // const status = vscode.window.createStatusBarItem();
    // status.text = 'GenX Active';
    // status.show();
    // context.subscriptions.push(status);

    // 9. Terminal API
    // const terminal = vscode.window.createTerminal('GenX Terminal');
    // terminal.sendText('echo GenX Terminal Ready');

    // 10. FileSystem API
    // const fileUri = vscode.Uri.joinPath(context.globalStorageUri, 'genx.txt');
    // vscode.workspace.fs.writeFile(fileUri, Buffer.from('GenX file content'));

    // 11. Tree View
    // const treeDataProvider = {
    //     onDidChangeTreeData: new vscode.EventEmitter().event,
    //     getChildren() { return ['Node 1', 'Node 2']; },
    //     getTreeItem(label) { return new vscode.TreeItem(label); }
    // };
    // vscode.window.createTreeView('genxTree', { treeDataProvider });

    // 12. Webview
    // const panel = vscode.window.createWebviewPanel('genxWeb', 'GenX Dashboard', vscode.ViewColumn.One, {});
    // panel.webview.html = '<h1>GenX Webview</h1><p>JS Version</p>';

    // 13. Workspace Events
    // vscode.workspace.onDidSaveTextDocument((doc) => {
    //     console.log('Document saved:', doc.uri.fsPath);
    // });

    // vscode.workspace.onDidChangeTextDocument((event) => {
    //     console.log('Document changed:', event.document.uri.fsPath);
    // });

    // 14. Notebook Serializer Stub
    // vscode.notebooks.registerNotebookSerializer('genx-notebook', {
    //     deserializeNotebook(content) { return new vscode.NotebookData([]); },
    //     serializeNotebook(data) { return new Uint8Array(); }
    // });

    // 15. Authentication Provider Stub
    // const emitter = new vscode.EventEmitter();
    // vscode.authentication.registerAuthenticationProvider('genx-auth', 'GenX Auth', {
    //     onDidChangeSessions: emitter.event,
    //     provideSession() { return { id: '1', accessToken: 'token', account: { label: 'GenX' } }; },
    //     removeSession() {}
    // });

    // 16. Test Controller Stub
    // const testController = vscode.tests.createTestController('genxTestController', 'GenX Tests');
    // context.subscriptions.push(testController);

    // 17. Debug Adapter Stub
    // vscode.debug.registerDebugAdapterDescriptorFactory('genx-debug', {
    //     createDebugAdapterDescriptor(session) {
    //         return new vscode.DebugAdapterInlineImplementation({
    //             handleMessage(msg) {},
    //             sendMessage(msg) {},
    //             dispose() {}
    //         });
    //     }
    // });

    //18. Ghost autocomplete
    // let debounceTimer = null;
    // // supported_languages.forEach(lang => {
    //     context.subscriptions.push(vscode.languages.registerInlineCompletionItemProvider(
    //         { pattern: "**" },   // all files
    //         {
    //             provideInlineCompletionItems(document, position, context2, token) {

    //                 return new Promise((resolve) => {
    //                     if (!isEnabled()) return;
    //                     // Reset timer if user keeps typing
    //                     if (debounceTimer) clearTimeout(debounceTimer);

    //                     debounceTimer = setTimeout(async () => {

    //                         const fullText = document.getText();
    //                         const line = document.lineAt(position).text;
    //                         const prefix = getSmartPrefix(document, position)

    //                         console.log(prefix);

    //                         //
    //                         // CALL YOUR BACKEND FOR SUGGESTION
    //                         //
    //                         let suggestion = await getSuggestionFromBackend(prefix,fullText,position);

    //                         if (!suggestion) {
    //                             resolve([]);
    //                             return;
    //                         }

    //                         console.log("Suggestion received.", suggestion);
    //                         suggestion = extractCode(suggestion)
    //                         const inlineItem = new vscode.InlineCompletionItem(
    //                             suggestion,
    //                             new vscode.Range(position, position)
    //                         );

    //                         resolve([inlineItem]);

    //                     }, 10000); // <-- only change: wait 2 seconds after typing stops
    //                 });
    //             }
    //         }
    //     ));
    // })
context.subscriptions.push(
    vscode.languages.registerInlineCompletionItemProvider(
        { pattern: "**" },   // all files
        {
            async provideInlineCompletionItems(document, position, context2, token) {

                if (!isEnabled()) return [];

                const fullText = document.getText();
                const line = document.lineAt(position).text;
                const prefix = getSmartPrefix(document, position);

                console.log(prefix);

                //
                // CALL YOUR BACKEND FOR SUGGESTION
                //
                let suggestion = await getSuggestionFromBackend(prefix, fullText, position);

                if (!suggestion) {
                    return [];
                }

                console.log("Suggestion received.", suggestion);

                suggestion = extractCode(suggestion);

                return [
                    new vscode.InlineCompletionItem(
                        suggestion,
                        new vscode.Range(position, position)
                    )
                ];
            }
        }
    )
);

    console.log('GenX: All features loaded (JS)');
}

function deactivate() { }

module.exports = { activate, deactivate };