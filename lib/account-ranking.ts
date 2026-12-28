export type AccountPerformance = {
  accountId: string;
  platform: string;
  name: string;
  username: string | null;
  posts: number;
  measuredPosts: number;
  views: number;
  engagement: number;
  /** Undefined when the platform reported no likes, comments or shares, which is not the same as zero. */
  engagementPerPost?: number;
};

export function rankAccounts(accounts: AccountPerformance[]) {
  return [...accounts].sort((a, b) => (b.engagementPerPost ?? -1) - (a.engagementPerPost ?? -1) || b.views - a.views ||
    b.posts - a.posts || a.name.localeCompare(b.name));
}
