import React, { useState } from 'react';
import { MessageSquare, Send, User } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { Comment } from '../types/index.js';

interface CommentsSectionProps {
  experimentId: string;
  comments: Comment[];
  onCommentAdded: () => void;
}

export const CommentsSection: React.FC<CommentsSectionProps> = ({
  experimentId,
  comments,
  onCommentAdded,
}) => {
  const { token, user } = useAuth();
  const [content, setContent] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/experiments/${experimentId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content }),
      });
      if (res.ok) {
        setContent('');
        onCommentAdded();
      }
    } catch (err) {
      console.error('Failed to post comment:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <MessageSquare className="w-4 h-4 text-emerald-700" />
        <h3 className="text-sm font-bold text-slate-900">
          Research Annotations & Comments ({comments.length})
        </h3>
      </div>

      <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
        {comments.length === 0 ? (
          <p className="text-xs text-slate-400 italic">No annotations posted yet for this experiment.</p>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-[11px]">
                <span className="font-semibold text-slate-800 flex items-center gap-1 font-mono">
                  <User className="w-3 h-3 text-emerald-700" /> {c.user_email}
                </span>
                <span>{new Date(c.created_at).toLocaleString()}</span>
              </div>
              <p className="text-slate-700 leading-relaxed font-sans">{c.content}</p>
            </div>
          ))
        )}
      </div>

      {user?.role !== 'viewer' && (
        <form onSubmit={handleSubmit} className="flex gap-2 pt-2 border-t border-slate-100">
          <input
            type="text"
            placeholder="Add research note, reagent batch #, or observation..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isSubmitting || !content.trim()}
            className="px-3.5 py-2 bg-[#0d1f13] hover:bg-emerald-950 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1 transition"
          >
            <Send className="w-3.5 h-3.5" /> Post
          </button>
        </form>
      )}
    </div>
  );
};
