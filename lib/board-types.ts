export type Role = "visitor" | "member" | "admin";

export interface UserAccount {
  id: string;
  username: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
}

export interface IdeaComment {
  id: string;
  ideaId: string;
  authorId: string;
  authorName: string;
  content: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export interface Idea {
  id: string;
  title: string;
  description: string;
  category: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
  pinned: boolean;
  upvotes: string[];
  comments: IdeaComment[];
}

export function sortIdeasWithPinnedFirst(ideas: Idea[]): Idea[] {
  return [...ideas].sort((a, b) => {
    if (a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}