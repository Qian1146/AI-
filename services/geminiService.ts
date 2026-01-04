
import { GoogleGenAI, Type } from "@google/genai";
import { Chapter, Character, EpisodeOutline, WorldBuilding } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const MODEL_NAME = 'gemini-3-pro-preview';

// 阶段 1: 提取章纲、角色和世界观
export const generateFoundation = async (input: string | { data: string, mimeType: string }): Promise<{ chapters: Chapter[], characters: Character[], worldBuilding: WorldBuilding }> => {
  let contentPart: any;
  if (typeof input === 'string') {
    contentPart = { text: `请深度分析以下小说内容，并提取三部分内容：
1. 逻辑清晰的章节和大纲摘要 (Chapters)
2. 核心角色设定 (Characters)
3. 世界观设定，包括背景环境、核心规则和视觉建议 (WorldBuilding)

**必须使用中文返回结果**，格式为 JSON。

小说内容: ${input.substring(0, 30000)}` };
  } else {
    contentPart = [
      { inlineData: input },
      { text: "请深度分析这份文档，提取逻辑章节大纲、核心角色设定、以及世界观设定。**必须使用中文返回结果**，格式为 JSON。" }
    ];
  }

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: typeof input === 'string' ? contentPart.text : { parts: contentPart },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          chapters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
              },
              required: ["id", "title", "summary"]
            }
          },
          characters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                role: { type: Type.STRING },
                description: { type: Type.STRING },
              },
              required: ["name", "role", "description"]
            }
          },
          worldBuilding: {
            type: Type.OBJECT,
            properties: {
              setting: { type: Type.STRING },
              rules: { type: Type.STRING },
              visualStyle: { type: Type.STRING },
            },
            required: ["setting", "rules", "visualStyle"]
          }
        },
        required: ["chapters", "characters", "worldBuilding"]
      }
    }
  });
  return JSON.parse(response.text || "{}");
};

// 阶段 2: 基于基础设定生成集纲
export const generateEpisodeOutlines = async (foundation: { chapters: Chapter[], characters: Character[], worldBuilding: WorldBuilding }): Promise<EpisodeOutline[]> => {
  const chaptersSummary = foundation.chapters.map(c => `第 ${c.id} 章: ${c.title} - ${c.summary}`).join('\n');
  const charStr = foundation.characters.map(c => `${c.name} (${c.role})`).join(', ');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: `基于以下小说基础设定，将其规划成适合改编为漫剧/短剧的集纲。每集应有明确的冲突和钩子。
    
世界观: ${foundation.worldBuilding.setting}
核心角色: ${charStr}
章节内容参考:
${chaptersSummary}

**必须使用中文返回结果**，格式为 JSON。`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            episodeNumber: { type: Type.INTEGER },
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            keyEvents: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["episodeNumber", "title", "summary", "keyEvents"]
        }
      }
    }
  });
  return JSON.parse(response.text || "[]");
};

// 阶段 3: 生成具体剧本
export const generateScript = async (
  episode: EpisodeOutline, 
  world: WorldBuilding, 
  characters: Character[],
  format: 'short-drama' | 'manga'
): Promise<string> => {
  const charStr = characters.map(c => `${c.name} (${c.role}): ${c.description}`).join('\n');
  
  const prompt = `请创作第 ${episode.episodeNumber} 集：“${episode.title}” 的专业脚本。要求全文中文，并严格遵守以下格式规范：

# 格式规范要求
1. 整体结构：
   第${episode.episodeNumber}集：${episode.title}
   [场次序号，如 1-1, 1-2]
   时段/内外 地点（环境特征） 人物：角色A、角色B

2. 符号语法：
   ▲ = 画面/动作/镜头推进（必须是可视化的短句）
   【】 = 屏幕文字/字幕/道具介绍（例如：【字幕：xxx】）
   -VO-：= 声音层（例如：-VO-：重型机甲踏步声）
   OS = 人物内心独白（格式：角色（OS，情绪）：内容）

3. 台词：角色（情绪/动作）：内容

4. 【卡点】钩子（结尾必须包含）：
   - 使用 【卡点】 标识
   - 必须包含 ▲[标红] 标识的视觉爆点或定格画面
   - 包含一句引发悬念的 OS 或台词
   - 包含 【字幕：下集预告/悬念问题】

# 背景信息
世界观: ${world.setting}
视觉风格: ${world.visualStyle}
设定规则: ${world.rules}
核心角色:
${charStr}

# 本集内容
摘要: ${episode.summary}
关键事件: ${episode.keyEvents.join('、')}

请直接开始输出脚本内容。`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: { temperature: 0.8 }
  });
  
  return response.text || "生成失败。";
};
