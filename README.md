# PromptOps

PromptOps gives teams a shared history of the instructions they give AI models. Teams can see how a prompt changed, compare how much each version cost to run, and trace generated code back to the prompt that produced it.

[Open PromptOps](https://fhsu-csi441-team-c-propmtops.vercel.app)

## The problem

When a team keeps prompts in chat threads, shared documents, and application code, several copies can look current. If an AI assistant starts giving different answers after an edit, the team first has to find the exact wording that changed. If a coding agent also edited several files, developers need a record of those changes before they can decide what to keep or restore.

## What you can do

- **Track prompt revisions.** Organize prompts in a shared workspace, save edits as new versions, and compare the wording of two revisions. Workspace roles control who can view and edit them.
- **Compare usage across versions.** Use measurements reported by connected applications to compare token counts, response times, and estimated costs for the same model and workload.
- **Trace generated code.** See which prompt version produced a set of files and compare the files across generations. In local development, you can also test a prompt or generate code with a configured AI provider.
- **Review and recover agent edits.** Capture file changes from a coding session, inspect what the agent added or removed, and restore the recorded files on your machine with the PromptOps command-line tool.
- **Use prompts in your editor.** Connect a compatible AI assistant to your workspace through the Model Context Protocol (MCP) so it can look up a saved prompt while you work.

## Try it

Sign in or create an account, then save a prompt such as “Summarize this support ticket.” Edit it to ask for “the customer’s issue and one suggested next step.” Save the revision and open the prompt’s history to see both versions.

Built by Team C for CSCI 441 Software Engineering at Fort Hays State University.
