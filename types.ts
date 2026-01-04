
export interface Chapter {
  id: string;
  title: string;
  summary: string;
}

export interface Character {
  name: string;
  role: string;
  description: string;
}

export interface WorldBuilding {
  setting: string;
  rules: string;
  visualStyle: string;
}

export interface EpisodeOutline {
  episodeNumber: number;
  title: string;
  summary: string;
  keyEvents: string[];
}

export interface ProjectState {
  id: string;
  lastUpdated: number;
  novelTitle: string;
  rawContent: string;
  chapters: Chapter[];
  characters: Character[];
  worldBuilding: WorldBuilding | null;
  episodeOutlines: EpisodeOutline[];
  scripts: Record<number, string>; // episodeNumber -> markdown script
  currentStep: Step;
}

export type Step = 'input' | 'foundation' | 'episodes' | 'script';
