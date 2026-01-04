
import React, { useState, useEffect, useRef } from 'react';
import { Step, ProjectState, Chapter, Character, EpisodeOutline, WorldBuilding } from './types';
import { generateFoundation, generateEpisodeOutlines, generateScript } from './services/geminiService';
import { 
  BookOpen, Map, FileText, ChevronRight, Loader2, Sparkles, 
  User, Upload, File, X, Clock, Trash2, Plus, History, ChevronLeft,
  CheckCircle2, Globe, LayoutDashboard
} from 'lucide-react';
import mammoth from 'mammoth';

const STORAGE_KEY = 'novel2script_history_v5';

const createEmptyProject = (): ProjectState => ({
  id: Math.random().toString(36).substring(2, 11),
  lastUpdated: Date.now(),
  novelTitle: '',
  rawContent: '',
  chapters: [],
  characters: [],
  worldBuilding: null,
  episodeOutlines: [],
  scripts: {},
  currentStep: 'input',
});

const App: React.FC = () => {
  const [project, setProject] = useState<ProjectState>(createEmptyProject());
  const [history, setHistory] = useState<ProjectState[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try { setHistory(JSON.parse(saved)); } catch (e) { console.error(e); }
    }
  }, []);

  useEffect(() => {
    if (project.novelTitle || project.chapters.length > 0) {
      const updatedHistory = [...history];
      const index = updatedHistory.findIndex(p => p.id === project.id);
      const projectToSave = { ...project, lastUpdated: Date.now() };
      if (index > -1) { updatedHistory[index] = projectToSave; } 
      else { updatedHistory.unshift(projectToSave); }
      const finalHistory = updatedHistory.slice(0, 20);
      setHistory(finalHistory);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(finalHistory));
    }
  }, [project]);

  const readFileAsText = (file: File): Promise<string> => new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsText(file);
  });
  const readFileAsArrayBuffer = (file: File): Promise<ArrayBuffer> => new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res(r.result as ArrayBuffer); r.onerror = rej; r.readAsArrayBuffer(file);
  });
  const readFileAsBase64 = (file: File): Promise<string> => new Promise((res, rej) => {
    const r = new FileReader(); r.onload = () => res((r.result as string).split(',')[1]); r.onerror = rej; r.readAsDataURL(file);
  });

  const handleFileSelect = (selectedFile: File) => {
    setFile(selectedFile);
    setProject(p => ({ 
      ...p, 
      novelTitle: selectedFile.name.replace(/\.[^/.]+$/, "") 
    }));
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      handleFileSelect(f);
      // 重置 value 确保下次选择同一文件也能触发 onChange
      e.target.value = '';
    }
  };

  const handleNovelSubmit = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      let res: any;
      if (ext === 'txt') res = await generateFoundation(await readFileAsText(file));
      else if (ext === 'docx') {
        const { value } = await mammoth.extractRawText({ arrayBuffer: await readFileAsArrayBuffer(file) });
        res = await generateFoundation(value);
      } else if (ext === 'pdf') {
        res = await generateFoundation({ data: await readFileAsBase64(file), mimeType: 'application/pdf' });
      } else { alert("格式不支持"); setLoading(false); return; }
      setProject(p => ({ ...p, ...res, currentStep: 'foundation' }));
    } catch (e) { alert("基础设定分析失败"); } finally { setLoading(false); }
  };

  const handleEpisodesSubmit = async () => {
    if (!project.worldBuilding) return;
    setLoading(true);
    try {
      const data = await generateEpisodeOutlines({ 
        chapters: project.chapters, 
        characters: project.characters, 
        worldBuilding: project.worldBuilding 
      });
      setProject(p => ({ ...p, episodeOutlines: data, currentStep: 'episodes' }));
    } catch (e) { alert("集纲生成失败"); } finally { setLoading(false); }
  };

  const handleGenerateAllMangaScripts = async () => {
    if (!project.worldBuilding) return;
    setLoading(true);
    try {
      const newScripts: Record<number, string> = { ...project.scripts };
      for (const ep of project.episodeOutlines) {
        if (!newScripts[ep.episodeNumber]) {
          const script = await generateScript(ep, project.worldBuilding, project.characters, 'manga');
          newScripts[ep.episodeNumber] = script;
          setProject(p => ({ ...p, scripts: { ...newScripts } }));
        }
      }
      setProject(p => ({ ...p, scripts: newScripts, currentStep: 'script' }));
    } catch (e) { alert("批量生成剧本失败"); } finally { setLoading(false); }
  };

  const loadProject = (p: ProjectState) => { 
    setProject(p); 
    setIsHistoryOpen(false); 
    setFile(null); 
  };
  
  const startNewProject = () => { 
    setProject(createEmptyProject()); 
    setFile(null); 
    setIsHistoryOpen(false); 
  };

  const isStepUnlocked = (step: Step): boolean => {
    if (step === 'input') return true;
    if (step === 'foundation') return project.chapters.length > 0;
    if (step === 'episodes') return project.episodeOutlines.length > 0;
    if (step === 'script') return Object.keys(project.scripts).length > 0;
    return false;
  };

  const goToStep = (step: Step) => {
    if (isStepUnlocked(step)) {
      setProject(p => ({ ...p, currentStep: step }));
    }
  };

  const stepLabels: Record<Step, string> = {
    'input': '上传小说', 'foundation': '基础设定', 'episodes': '集纲规划', 'script': '正式剧本'
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-50 relative">
      {/* Side History */}
      <div className={`fixed inset-y-0 right-0 w-80 bg-white shadow-2xl z-[60] transform transition-transform duration-300 ease-in-out border-l flex flex-col ${isHistoryOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="p-6 border-b flex items-center justify-between bg-slate-50/50">
          <h3 className="font-bold text-lg flex items-center gap-2"><History className="text-indigo-600" /> 历史记录</h3>
          <button onClick={() => setIsHistoryOpen(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors"><ChevronRight /></button>
        </div>
        <div className="p-4 flex-1 overflow-y-auto space-y-3">
          <button onClick={startNewProject} className="w-full py-3 border-2 border-dashed rounded-xl text-slate-500 font-bold flex items-center justify-center gap-2 hover:border-indigo-300 hover:text-indigo-600 mb-4 transition-all"><Plus size={16}/> 新建改编</button>
          {history.map(item => (
            <div key={item.id} onClick={() => loadProject(item)} className={`p-4 rounded-xl border cursor-pointer transition-all ${project.id === item.id ? 'border-indigo-600 bg-indigo-50 shadow-sm' : 'hover:bg-slate-50 border-transparent bg-slate-50/50'}`}>
              <h4 className="font-bold text-sm line-clamp-1">{item.novelTitle || '未命名'}</h4>
              <p className="text-[10px] text-slate-400 mt-1">{new Date(item.lastUpdated).toLocaleString()}</p>
              <div className="flex gap-1 mt-2">
                <div className={`h-1 flex-1 rounded-full ${item.chapters.length > 0 ? 'bg-indigo-400' : 'bg-slate-200'}`} />
                <div className={`h-1 flex-1 rounded-full ${item.episodeOutlines.length > 0 ? 'bg-indigo-400' : 'bg-slate-200'}`} />
                <div className={`h-1 flex-1 rounded-full ${Object.keys(item.scripts).length > 0 ? 'bg-indigo-400' : 'bg-slate-200'}`} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 glass-morphism border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg text-white shadow-lg shadow-indigo-100"><Sparkles /></div>
          <div>
            <h1 className="font-bold text-xl tracking-tight">Novel2Script AI</h1>
            <p className="text-xs text-slate-500 font-medium">深度改编工作站</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <nav className="hidden lg:flex items-center gap-4">
            {(['input', 'foundation', 'episodes', 'script'] as Step[]).map((s, idx) => {
              const unlocked = isStepUnlocked(s);
              const active = project.currentStep === s;
              return (
                <React.Fragment key={s}>
                  <button 
                    disabled={!unlocked}
                    onClick={() => goToStep(s)}
                    className={`flex items-center gap-2 transition-all group ${active ? 'text-indigo-600 scale-105' : unlocked ? 'text-slate-600 hover:text-indigo-400' : 'text-slate-300 cursor-not-allowed'}`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold border transition-all ${active ? 'bg-indigo-600 text-white border-indigo-600' : unlocked ? 'bg-white border-slate-200 group-hover:border-indigo-400' : 'bg-slate-50 border-transparent'}`}>
                      {idx + 1}
                    </span>
                    <span className={`text-xs font-bold ${active ? 'decoration-2' : ''}`}>{stepLabels[s]}</span>
                  </button>
                  {idx < 3 && <ChevronRight size={12} className="text-slate-200" />}
                </React.Fragment>
              );
            })}
          </nav>
          <button onClick={() => setIsHistoryOpen(true)} className="flex items-center gap-2 px-4 py-2 bg-white border rounded-xl text-sm font-bold shadow-sm hover:bg-slate-50 transition-all active:scale-95"><History size={16}/> 历史</button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-6 pb-24">
        {loading && (
          <div className="fixed inset-0 z-[70] bg-white/60 backdrop-blur-sm flex items-center justify-center">
            <div className="bg-white p-10 rounded-3xl shadow-2xl border flex flex-col items-center gap-6">
              <Loader2 className="text-indigo-600 animate-spin" size={56} />
              <div className="text-center">
                <p className="font-extrabold text-xl text-slate-900">AI 正在深度处理中...</p>
                <p className="text-sm text-slate-500 mt-1 italic">正在根据您的小说构建整个宇宙，请稍候</p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 1: INPUT */}
        {project.currentStep === 'input' && (
          <div className="max-w-3xl mx-auto space-y-12 py-12 animate-in fade-in slide-in-from-bottom-8 duration-500">
            <div className="text-center space-y-4">
              <h2 className="text-5xl font-black text-slate-900 tracking-tight">故事由此开始</h2>
              <p className="text-slate-500 text-lg">上传小说文稿，AI 将一键提取基础设定、规划集纲并生成剧本</p>
            </div>
            <div 
              onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={e => { e.preventDefault(); setIsDragging(false); const f = e.dataTransfer.files?.[0]; if(f) { handleFileSelect(f); } }}
              className={`border-4 border-dashed rounded-3xl p-20 flex flex-col items-center gap-8 transition-all ${isDragging ? 'border-indigo-600 bg-indigo-50/50 scale-[1.02]' : 'border-slate-200 hover:border-indigo-400 shadow-sm'}`}
            >
              {!file ? (
                <>
                  <div className="p-6 bg-indigo-50 rounded-full text-indigo-500 cursor-pointer hover:bg-indigo-100 transition-colors" onClick={() => fileInputRef.current?.click()}><Upload size={56} /></div>
                  <div className="text-center space-y-2">
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="text-2xl font-bold text-indigo-600 hover:text-indigo-700 transition-colors">点击上传文稿</button>
                    <p className="text-slate-400 font-medium">或将文件拖拽至此处 (TXT, PDF, DOCX)</p>
                  </div>
                  <input ref={fileInputRef} type="file" onChange={onFileInputChange} className="hidden" accept=".txt,.pdf,.docx" />
                </>
              ) : (
                <div className="w-full space-y-8">
                  <div className="flex items-center justify-between bg-white p-8 rounded-2xl border shadow-sm">
                    <div className="flex items-center gap-5">
                      <div className="p-4 bg-indigo-50 rounded-xl text-indigo-600"><FileText size={44} /></div>
                      <div>
                        <p className="font-bold text-xl text-slate-900">{file.name}</p>
                        <p className="text-sm text-slate-500 mt-1 font-medium tracking-wide">{(file.size/1024/1024).toFixed(2)} MB • 准备就绪</p>
                      </div>
                    </div>
                    <button type="button" onClick={() => setFile(null)} className="text-slate-300 hover:text-red-500 p-3 transition-colors"><X size={28}/></button>
                  </div>
                  <div className="space-y-3">
                    <label className="text-sm font-bold text-slate-600 ml-1 uppercase tracking-widest">改编项目标题</label>
                    <input type="text" value={project.novelTitle} onChange={e => setProject(p => ({ ...p, novelTitle: e.target.value }))} className="w-full p-5 border-2 rounded-2xl font-bold text-xl focus:border-indigo-500 focus:ring-4 focus:ring-indigo-50 outline-none transition-all" placeholder="输入故事标题..." />
                  </div>
                  <button type="button" onClick={handleNovelSubmit} className="w-full bg-indigo-600 text-white font-black py-6 rounded-2xl shadow-2xl shadow-indigo-200 hover:bg-indigo-700 hover:translate-y-[-2px] active:translate-y-[1px] flex items-center justify-center gap-3 transition-all text-xl">
                    开启 AI 改编引擎 <ChevronRight size={24}/>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: FOUNDATION (CHAPTERS + WORLD + CHARACTERS) */}
        {project.currentStep === 'foundation' && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row items-center justify-between gap-6 bg-white p-8 rounded-3xl shadow-sm border">
              <div className="flex items-center gap-4">
                <div className="bg-indigo-600 p-3 rounded-2xl text-white shadow-lg"><LayoutDashboard size={28}/></div>
                <div>
                  <h2 className="text-3xl font-black text-slate-900">基础设定概览</h2>
                  <p className="text-slate-500 font-medium">章纲、角色与世界观已同步提取</p>
                </div>
              </div>
              <div className="flex gap-4">
                <button type="button" onClick={() => goToStep('input')} className="px-8 py-3 border-2 rounded-2xl font-bold text-slate-600 hover:bg-slate-50 transition-all flex items-center gap-2">修改文稿</button>
                <button type="button" onClick={handleEpisodesSubmit} className="px-8 py-3 bg-indigo-600 text-white rounded-2xl font-black shadow-xl shadow-indigo-100 hover:bg-indigo-700 flex items-center gap-2 transition-all hover:scale-105">下一步：生成集纲 <ChevronRight size={20}/></button>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-8">
              {/* Characters & World */}
              <div className="lg:col-span-4 space-y-8">
                <section className="bg-white p-8 rounded-3xl shadow-sm border space-y-6">
                  <h3 className="font-black text-xl flex items-center gap-3 text-indigo-600"><User /> 核心角色提取</h3>
                  <div className="space-y-6">
                    {project.characters.map((c, i) => (
                      <div key={i} className="pb-6 border-b last:border-0 group">
                        <p className="font-extrabold text-lg text-slate-900 group-hover:text-indigo-600 transition-colors">{c.name}</p>
                        <span className="inline-block bg-indigo-50 text-indigo-600 text-[10px] font-black px-2 py-0.5 rounded-md uppercase tracking-widest mt-1 mb-2">{c.role}</span>
                        <p className="text-sm text-slate-600 leading-relaxed">{c.description}</p>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="bg-white p-8 rounded-3xl shadow-sm border space-y-6">
                  <h3 className="font-black text-xl flex items-center gap-3 text-indigo-600"><Globe /> 世界观设定</h3>
                  <div className="space-y-6">
                    <div><span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">环境与背景</span><p className="text-sm text-slate-700 leading-relaxed">{project.worldBuilding?.setting}</p></div>
                    <div><span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">法则与设定</span><p className="text-sm text-slate-700 leading-relaxed">{project.worldBuilding?.rules}</p></div>
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100"><span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block mb-1">视觉调向</span><p className="text-sm text-indigo-700 font-medium italic">{project.worldBuilding?.visualStyle}</p></div>
                  </div>
                </section>
              </div>

              {/* Chapters */}
              <div className="lg:col-span-8 space-y-6">
                <h3 className="font-black text-xl flex items-center gap-3 px-2 text-slate-800"><FileText className="text-indigo-600"/> 章节结构大纲</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  {project.chapters.map(ch => (
                    <div key={ch.id} className="bg-white p-6 rounded-2xl border shadow-sm group relative hover:border-indigo-400 transition-all">
                      <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-600 scale-y-0 group-hover:scale-y-100 transition-transform origin-top rounded-l-2xl" />
                      <div className="flex items-center gap-2 mb-3">
                        <span className="bg-slate-100 px-2 py-1 rounded-lg text-[10px] font-black text-slate-500 uppercase">第 {ch.id} 章</span>
                        <h4 className="font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">{ch.title}</h4>
                      </div>
                      <p className="text-slate-600 text-sm leading-relaxed line-clamp-4">{ch.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: EPISODES */}
        {project.currentStep === 'episodes' && (
          <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col sm:flex-row items-center justify-between bg-white p-6 rounded-3xl border shadow-sm gap-4">
              <div className="flex items-center gap-4">
                 <div className="bg-indigo-600 p-2 rounded-xl text-white shadow-lg"><BookOpen size={24}/></div>
                 <h2 className="text-2xl font-black text-slate-900">集纲规划</h2>
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => goToStep('foundation')} className="px-5 py-2.5 bg-white border-2 rounded-2xl font-bold text-sm text-slate-600 flex items-center gap-2 transition-colors hover:bg-slate-50"><ChevronLeft size={18}/> 返回设定</button>
                <button type="button" onClick={handleGenerateAllMangaScripts} className="px-6 py-2.5 bg-indigo-600 text-white rounded-2xl font-black shadow-xl shadow-indigo-100 flex items-center gap-2 hover:bg-indigo-700 transition-all hover:scale-105">下一步：生成完整剧本 <ChevronRight size={18}/></button>
              </div>
            </div>

            <div className="space-y-6">
              {project.episodeOutlines.map(ep => (
                <div key={ep.episodeNumber} className="bg-white p-8 rounded-3xl border shadow-sm group hover:ring-4 hover:ring-indigo-50/50 transition-all border-slate-200">
                  <div className="flex justify-between items-start gap-4 mb-6">
                    <div>
                      <span className="inline-block bg-indigo-100 text-indigo-700 text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-tighter mb-2">EPISODE {ep.episodeNumber}</span>
                      <h3 className="text-2xl font-black text-slate-900 group-hover:text-indigo-600 transition-colors">{ep.title}</h3>
                    </div>
                    {project.scripts[ep.episodeNumber] && <CheckCircle2 className="text-emerald-500" size={32} />}
                  </div>
                  <p className="text-slate-600 text-md mb-6 leading-relaxed font-medium">{ep.summary}</p>
                  <div className="flex flex-wrap gap-2 pt-4 border-t border-slate-50">
                    {ep.keyEvents.map((v, i) => (
                      <span key={i} className="bg-slate-50 text-slate-500 border border-slate-100 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest">{v}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* STEP 4: SCRIPT */}
        {project.currentStep === 'script' && (
          <div className="max-w-4xl mx-auto space-y-10 animate-in zoom-in-95 duration-500">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="bg-indigo-600 p-2 rounded-xl text-white"><Sparkles size={24}/></div>
                <div><h2 className="text-3xl font-black text-slate-900">正式漫剧脚本</h2><p className="text-slate-500 font-medium">共计 {Object.keys(project.scripts).length} 集专业脚本已生成</p></div>
              </div>
              <button type="button" onClick={() => goToStep('episodes')} className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 font-bold transition-colors"><ChevronLeft size={20}/> 返回集纲</button>
            </div>
            
            <div className="space-y-16">
              {project.episodeOutlines.map(ep => (
                <div key={ep.episodeNumber} className="space-y-6">
                  <div className="flex items-center gap-6 px-4">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-sm font-black text-slate-400 uppercase tracking-[0.2em] whitespace-nowrap">第 {ep.episodeNumber} 集：{ep.title}</span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>
                  <div className="bg-slate-900 rounded-[2.5rem] p-12 shadow-2xl border border-slate-800 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/10 blur-[80px] group-hover:bg-indigo-500/20 transition-all" />
                    <div className="prose prose-invert prose-indigo max-w-none text-slate-300 font-mono text-md leading-relaxed whitespace-pre-wrap selection:bg-indigo-500/50">
                      {project.scripts[ep.episodeNumber] || "脚本内容生成中..."}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row justify-center gap-6 pt-12">
              <button type="button" onClick={() => window.print()} className="bg-indigo-600 text-white px-12 py-5 rounded-2xl font-black shadow-2xl shadow-indigo-200 flex items-center justify-center gap-3 hover:scale-105 transition-all text-lg"><FileText size={24}/> 导出全套漫剧剧本</button>
              <button type="button" onClick={startNewProject} className="bg-white border-2 text-slate-600 px-12 py-5 rounded-2xl font-black shadow-sm flex items-center justify-center gap-3 hover:bg-slate-50 transition-all text-lg"><Plus size={24}/> 开始新故事改编</button>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-white border-t p-12 mt-20">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-5">
            <div className="bg-slate-100 p-3 rounded-2xl text-slate-400 shadow-inner"><Sparkles size={24}/></div>
            <div>
              <p className="text-md font-black text-slate-900">Novel2Script Engine v2.6</p>
              <p className="text-sm text-slate-400 font-medium">Powered by Gemini 3 Pro • 基于漫剧工业标准</p>
            </div>
          </div>
          <div className="flex flex-col items-center md:items-end gap-2">
            <p className="text-slate-400 text-xs font-black uppercase tracking-widest">© 2024 Novel2Script AI STUDIO</p>
            <p className="text-slate-300 text-[10px] font-medium uppercase tracking-tighter">ALL RIGHTS RESERVED • PRO SCENARIO ENGINE</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
