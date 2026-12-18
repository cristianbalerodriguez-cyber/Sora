declare module 'yt-search' {
  export interface VideoSearchResult {
    videoId: string;
    url: string;
    title: string;
    description: string;
    image: string;
    thumbnail: string;
    seconds: number;
    timestamp: string;
    views: number;
    ago: string;
    author: {
      name: string;
      url: string;
    };
  }

  export interface SearchResult {
    videos: VideoSearchResult[];
  }

  function yts(query: string): Promise<SearchResult>;
  export default yts;
}
