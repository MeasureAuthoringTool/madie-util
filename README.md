# madie-util

madie-util is a system utility module designed to pass shared modules and state across single spa microfrontends.

## Measure comment deletion

With the `Commenting` feature enabled, deleting a measure comment with replies
retains the thread with `content: null` and `edited: false`. Null content is the
persisted deletion marker, not placeholder HTML. The UI renders
_This comment has been deleted_, preserves the author and original timestamp,
hides editing actions, and still allows replies. Comments without replies are
removed. Library comment deletion is unchanged.
