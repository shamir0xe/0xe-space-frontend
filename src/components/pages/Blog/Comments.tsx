import { useAuth } from "@/components/AuthContext";
import isLoggedIn from "@/actions/user/isLoggedIn";
import StarRating from "@/components/StarRating";
import { BlogAPI } from "@/facades/apiCall";
import { errorMessage } from "@/facades/apiCall/base";
import Comment from "@/models/comment";
import { hasNextPage } from "@/models/page";
import { useEffect, useState } from "react";

const PAGE_SIZE = 20;

const linkClass = "text-cyan-400 hover:underline text-sm";

/**
 * Comment thread of a post. The first page is loaded right away so the post
 * can show its first comment as a preview, and no button when there are none.
 */
const Comments = ({ postID }: { postID: string }) => {
  const { user } = useAuth();
  const loggedIn = isLoggedIn(user);
  const [comments, setComments] = useState<Comment[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (next: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await BlogAPI.getComments(postID, next, PAGE_SIZE);
      setComments((prev) => {
        if (next === 1) return res.items;
        // A comment added here may also arrive in a later page.
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...res.items.filter((c) => !seen.has(c.id))];
      });
      setTotal(res.total);
      setPage(next);
      setMore(hasNextPage(res));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postID]);

  const submit = async () => {
    const content = draft.trim();
    if (!content) return;
    setBusy(true);
    setError(null);
    try {
      const created = await BlogAPI.addComment(postID, content);
      setComments((prev) => [...prev, created]);
      setTotal((n) => n + 1);
      setDraft("");
      // Keep the new comment visible even when the thread was collapsed.
      setExpanded(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setError(null);
    try {
      await BlogAPI.deleteComment(id);
      setComments((prev) => prev.filter((c) => c.id !== id));
      setTotal((n) => Math.max(0, n - 1));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const rate = (id: string) => async (value: number | null) => {
    const stats =
      value === null
        ? await BlogAPI.unrateComment(id)
        : await BlogAPI.rateComment(id, value);
    setComments((prev) => prev.map((c) => (c.id === id ? { ...c, ...stats } : c)));
  };

  // Render nothing until the first page arrives, so the layout doesn't jump.
  if (page === 0) {
    return error ? <div className="px-5 pb-4 text-left text-red-400 text-sm">{error}</div> : null;
  }

  // 0 or 1 comment: nothing to expand. 2+: first comment, then "show all".
  const collapsible = total > 1;
  const open = !collapsible || expanded;
  const visible = open ? comments : comments.slice(0, 1);
  const showComposer = loggedIn && (total > 0 ? open : composing);

  if (total === 0 && !loggedIn && !error) return null;

  return (
    <div className="px-5 pb-4 text-left space-y-3">
      {visible.map((c) => (
        <div key={c.id} className="border-l-2 border-gray-600 pl-3">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span>
              <strong className="text-gray-200">@{c.author.username}</strong> ·{" "}
              {c.created_at.toLocaleString()}
            </span>
            {loggedIn && (c.author.id === user.id || user.is_admin) && (
              <button type="button" className="hover:text-red-400" onClick={() => remove(c.id)}>
                delete
              </button>
            )}
          </div>
          <div className="whitespace-pre-wrap text-sm my-1">{c.content}</div>
          <StarRating size="sm" stats={c} onRate={loggedIn ? rate(c.id) : undefined} />
        </div>
      ))}

      {open && more && (
        <button type="button" disabled={busy} className={linkClass} onClick={() => load(page + 1)}>
          Load more comments
        </button>
      )}

      {collapsible && (
        <button type="button" className={`${linkClass} block`} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Hide comments" : `Show all ${total} comments`}
        </button>
      )}

      {total === 0 && loggedIn && !composing && (
        <button type="button" className={linkClass} onClick={() => setComposing(true)}>
          Add a comment
        </button>
      )}

      {showComposer && (
        <div className="flex flex-col gap-2">
          <textarea
            className="w-full rounded p-2 text-stone-950 text-sm"
            rows={3}
            maxLength={5000}
            placeholder="Write a comment..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            type="button"
            disabled={busy || !draft.trim()}
            className="self-end px-3 py-1 rounded bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-sm"
            onClick={submit}
          >
            Comment
          </button>
        </div>
      )}

      {!loggedIn && open && total > 0 && (
        <div className="text-gray-400 text-sm">Log in from the terminal to comment.</div>
      )}

      {error && <div className="text-red-400 text-sm">{error}</div>}
    </div>
  );
};

export default Comments;
