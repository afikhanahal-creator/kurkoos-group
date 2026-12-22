// Post stack tab: the full post studio (gallery, layer editor, captions, approval) lives in ./stack/ and runs in a frame.
// Approval and edits are stored through bridge.js in engine_docs (stackreviews, stackedits). Nothing here publishes or schedules.
export function viewStack() {
  return '<iframe src="./stack/" title="סטודיו הפוסטים" allow="clipboard-write" style="display:block;width:100%;height:calc(100dvh - 72px);min-height:560px;border:0;background:#f7f8fa"></iframe>'
}
export function bindStack() {}
