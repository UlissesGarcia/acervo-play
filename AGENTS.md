<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Store optional book covers as `books.cover_path` in the existing private books bucket; render them through the shared BookCover component using expiring signed URLs so subscription access policies remain authoritative.
- Apply reader brightness only to the rendered PDF canvas so navigation and narration highlights remain legible and book files are unchanged.
- Resolve notification expiry through an authenticated server function; family profiles inherit their verified owner's subscription, while administrators receive no expiry alerts.
- Keep the local notification worker separate from app-shell caching; local reminders require the app open, and background push must not be claimed until a push provider is linked.
