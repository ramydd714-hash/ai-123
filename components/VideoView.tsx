
import React, { useState, useEffect } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import { GeneratedVideo } from '../types';

interface YouTubeDetails {
  title: string;
  description: string;
  tags: string[];
}

interface ExtendedVideo extends GeneratedVideo {
  ytDetails?: YouTubeDetails;
  isPublished?: boolean;
  scheduledTime?: string;
  resolution?: '720p' | '1080p';
}

const VideoView: React.FC = () => {
  const [userPrompt, setUserPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [videos, setVideos] = useState<ExtendedVideo[]>([]);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
  const [hasKey, setHasKey] = useState<boolean>(false);
  const [isChannelLinked, setIsChannelLinked] = useState<boolean>(false);
  const [channelName, setChannelName] = useState<string>('');
  const [publishType, setPublishType] = useState<'immediate' | 'scheduled'>('immediate');
  const [scheduledDate, setScheduledDate] = useState<string>('');

  useEffect(() => {
    checkKeyStatus();
    const savedChannel = localStorage.getItem('yt_channel_name');
    if (savedChannel) {
      setChannelName(savedChannel);
      setIsChannelLinked(true);
    }
    
    const nextHour = new Date();
    nextHour.setHours(nextHour.getHours() + 1);
    setScheduledDate(nextHour.toISOString().slice(0, 16));
  }, []);

  const checkKeyStatus = async () => {
    if (window.aistudio) {
      const selected = await window.aistudio.hasSelectedApiKey();
      setHasKey(selected);
    }
  };

  const handleLinkChannel = () => {
    const name = window.prompt("أدخل اسم قناتك على يوتيوب للربط المحاكي:");
    if (name) {
      setChannelName(name);
      setIsChannelLinked(true);
      localStorage.setItem('yt_channel_name', name);
    }
  };

  const handleOpenKeyPicker = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasKey(true);
    }
  };

  const generateYouTubeMetadata = async (videoDescription: string, isScheduled: boolean, scheduleTime?: string): Promise<YouTubeDetails> => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const context = isScheduled ? `هذا الفيديو مجدول للنشر في ${scheduleTime}. أضف عبارة تشويقية عن العرض الأول في الوصف.` : "";
    
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `بصفتك خبير سيو يوتيوب، قم بإنشاء عنوان جذاب ووصف غني بالكلمات المفتاحية وعلامات (tags) لهذا الفيديو: "${videoDescription}". ${context}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: "عنوان الفيديو" },
            description: { type: Type.STRING, description: "وصف مفصل" },
            tags: { type: Type.ARRAY, items: { type: Type.STRING }, description: "علامات دلالية" }
          },
          required: ["title", "description", "tags"]
        }
      }
    });
    
    return JSON.parse(response.text || "{}");
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userPrompt.trim() || isGenerating) return;
    if (!isChannelLinked) {
      alert("يرجى ربط قناة يوتيوب أولاً!");
      return;
    }

    setIsGenerating(true);
    setLoadingStep("جاري تحليل المحتوى وصياغة بيانات السيو والجدولة...");

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const ytDetails = await generateYouTubeMetadata(
        userPrompt, 
        publishType === 'scheduled', 
        scheduledDate
      );
      
      setLoadingStep(`جاري توليد الفيديو بدقة ${resolution} عبر Veo 3.1...`);

      let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: userPrompt,
        config: {
          numberOfVideos: 1,
          resolution: resolution,
          aspectRatio: aspectRatio
        }
      });

      while (!operation.done) {
        await new Promise(resolve => setTimeout(resolve, 10000));
        setLoadingStep("جاري تحريك المشاهد ومعالجة الإطارات السينمائية...");
        operation = await ai.operations.getVideosOperation({ operation: operation });
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      if (downloadLink) {
        const fetchResponse = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
        const videoBlob = await fetchResponse.blob();
        const videoUrl = URL.createObjectURL(videoBlob);

        const newVideo: ExtendedVideo = {
          id: Date.now().toString(),
          url: videoUrl,
          prompt: userPrompt,
          timestamp: Date.now(),
          ytDetails,
          isPublished: publishType === 'immediate',
          scheduledTime: publishType === 'scheduled' ? scheduledDate : undefined,
          resolution: resolution
        };
        setVideos(prev => [newVideo, ...prev]);
        setUserPrompt('');
        alert(publishType === 'immediate' ? "تم النشر بنجاح!" : `تمت جدولة الفيديو للنشر في: ${new Date(scheduledDate).toLocaleString('ar-EG')}`);
      }
    } catch (error: any) {
      console.error('Error:', error);
      if (error.message?.includes("Requested entity was not found")) {
        setHasKey(false);
        await handleOpenKeyPicker();
      } else {
        alert('فشل في التوليد. تأكد من صلاحية المفتاح والميزانية ودعم الدقة المختارة.');
      }
    } finally {
      setIsGenerating(false);
      setLoadingStep('');
    }
  };

  if (!hasKey) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-center bg-slate-50">
        <div className="max-w-md bg-white p-10 rounded-3xl shadow-xl border border-slate-100">
          <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 24 24"><path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z"/></svg>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 mb-4">مطلوب تفعيل الـ API</h2>
          <p className="text-slate-600 mb-6 leading-relaxed">توليد الفيديوهات الاحترافية يتطلب مفتاح API مرتبط بمشروع Google Cloud مدفوع.</p>
          <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-sm text-blue-600 mb-6 block underline font-bold">إعدادات الفوترة</a>
          <button onClick={handleOpenKeyPicker} className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold hover:bg-black transition-all shadow-lg mb-4">
            إعداد مفتاح API
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-7xl mx-auto h-full overflow-y-auto text-right">
      <div className="flex flex-col md:flex-row justify-between items-center mb-10 gap-4">
        <div className="text-right">
          <h2 className="text-4xl font-black text-slate-900 mb-2 italic tracking-tight uppercase">Studio Creator Pro</h2>
          <p className="text-slate-500">مركز الإنتاج السينمائي والجدولة الذكية</p>
        </div>
        
        <div className="flex items-center gap-3 bg-white p-2 pr-5 rounded-2xl shadow-sm border border-slate-100">
          {isChannelLinked ? (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">القناة المرتبطة</p>
                <p className="text-sm font-black text-red-600">{channelName}</p>
              </div>
              <div className="w-10 h-10 bg-red-600 rounded-full flex items-center justify-center text-white font-bold shadow-md">
                {channelName[0].toUpperCase()}
              </div>
            </div>
          ) : (
            <button onClick={handleLinkChannel} className="bg-red-600 text-white px-6 py-2 rounded-xl font-bold hover:bg-red-700 transition-all flex items-center gap-2 shadow-lg shadow-red-100">
               ربط قناة YouTube
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleGenerate} className="mb-12 bg-white p-8 rounded-[2.5rem] shadow-2xl border border-slate-100">
        <div className="space-y-8">
          <div className="grid grid-cols-1 xl:grid-cols-4 gap-8">
            <div className="xl:col-span-2 space-y-4">
               <label className="block text-sm font-black text-slate-400 uppercase tracking-widest">موضوع الفيديو (البرومبت)</label>
               <textarea
                value={userPrompt}
                onChange={(e) => setUserPrompt(e.target.value)}
                placeholder="صف مشهدك السينمائي بالتفصيل (الإضاءة، الحركة، النمط)..."
                className="w-full bg-slate-50 border-2 border-slate-100 rounded-3xl p-6 min-h-[220px] focus:ring-4 focus:ring-red-50 focus:border-red-500 outline-none transition-all text-right text-lg font-medium leading-relaxed shadow-inner"
              />
            </div>

            <div className="xl:col-span-2 space-y-6">
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 {/* خيارات العرض */}
                 <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                    <label className="block text-xs font-black text-slate-500 mb-4 uppercase">الأبعاد والجودة</label>
                    <div className="space-y-4">
                      <div className="flex gap-2 p-1 bg-white rounded-xl border border-slate-200">
                        <button 
                          type="button" 
                          onClick={() => setAspectRatio('16:9')} 
                          title="Switch to Landscape"
                          className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${aspectRatio === '16:9' ? 'bg-red-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-50'}`}
                        >
                          16:9 (Landscape)
                        </button>
                        <button 
                          type="button" 
                          onClick={() => setAspectRatio('9:16')} 
                          title="Switch to Portrait"
                          className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${aspectRatio === '9:16' ? 'bg-red-600 text-white shadow-md' : 'text-slate-400 hover:bg-slate-50'}`}
                        >
                          9:16 (Shorts)
                        </button>
                      </div>
                      <div className="flex gap-2 p-1 bg-white rounded-xl border border-slate-200">
                        <button type="button" onClick={() => setResolution('720p')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${resolution === '720p' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-400 hover:bg-slate-50'}`}>HD 720p</button>
                        <button type="button" onClick={() => setResolution('1080p')} className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${resolution === '1080p' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-400 hover:bg-slate-50'}`}>FHD 1080p</button>
                      </div>
                    </div>
                 </div>

                 {/* خيارات الجدولة */}
                 <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100">
                    <label className="block text-xs font-black text-slate-500 mb-4 uppercase">توقيت النشر</label>
                    <div className="space-y-3">
                      <button 
                        type="button"
                        onClick={() => setPublishType('immediate')}
                        className={`w-full px-4 py-3 rounded-xl border-2 transition-all flex items-center justify-between ${publishType === 'immediate' ? 'border-red-500 bg-white text-red-700' : 'border-slate-200 bg-white text-slate-400'}`}
                      >
                        <span className="font-bold text-xs text-right">نشر فوري</span>
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${publishType === 'immediate' ? 'border-red-500' : 'border-slate-300'}`}>
                            {publishType === 'immediate' && <div className="w-2 h-2 bg-red-500 rounded-full"></div>}
                        </div>
                      </button>
                      <button 
                        type="button"
                        onClick={() => setPublishType('scheduled')}
                        className={`w-full px-4 py-3 rounded-xl border-2 transition-all flex items-center justify-between ${publishType === 'scheduled' ? 'border-blue-500 bg-white text-blue-700' : 'border-slate-200 bg-white text-slate-400'}`}
                      >
                        <span className="font-bold text-xs">جدولة مخصصة</span>
                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${publishType === 'scheduled' ? 'border-blue-500' : 'border-slate-300'}`}>
                            {publishType === 'scheduled' && <div className="w-2 h-2 bg-blue-500 rounded-full"></div>}
                        </div>
                      </button>
                    </div>
                 </div>
               </div>

               {publishType === 'scheduled' && (
                 <div className="bg-blue-50/50 p-4 rounded-2xl border border-blue-100 animate-in fade-in zoom-in duration-300">
                   <label className="block text-[10px] font-black text-blue-600 mb-2 uppercase tracking-widest">حدد موعد العرض الأول</label>
                   <input 
                    type="datetime-local" 
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full p-3 rounded-xl border-2 border-blue-200 focus:border-blue-500 outline-none text-sm font-bold text-blue-900 bg-white"
                   />
                 </div>
               )}
            </div>
          </div>

          <div className="flex justify-center md:justify-end pt-4">
            <button
              type="submit"
              disabled={isGenerating || !userPrompt.trim() || !isChannelLinked}
              className="group bg-red-600 text-white px-16 py-5 rounded-[2rem] font-black hover:bg-red-700 disabled:bg-slate-200 transition-all flex items-center gap-6 shadow-2xl shadow-red-100 active:scale-95 text-xl"
            >
              {isGenerating ? (
                <>
                  <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
                  <span>{loadingStep}</span>
                </>
              ) : (
                <>
                  <span>{publishType === 'immediate' ? "بدء الإنتاج والنشر الآن" : "توليد وجدولة العرض"}</span>
                  <svg className="w-6 h-6 transition-transform group-hover:translate-x-[-4px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" /></svg>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      <div className="space-y-12 pb-24">
        {videos.map((vid) => (
          <div key={vid.id} className="bg-white rounded-[3.5rem] overflow-hidden shadow-2xl border border-slate-50 grid grid-cols-1 lg:grid-cols-5 hover:border-red-100 transition-colors">
            <div className="lg:col-span-2 relative bg-black aspect-video lg:aspect-auto">
              <video src={vid.url} className="w-full h-full object-cover" controls />
              <div className="absolute top-4 right-4 flex gap-2">
                <span className="bg-black/60 backdrop-blur-md text-white text-[10px] font-black px-3 py-1 rounded-full border border-white/20">
                  {vid.resolution}
                </span>
              </div>
              {!vid.isPublished && vid.scheduledTime && (
                <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-[3px] flex flex-col items-center justify-center text-white p-6 text-center">
                  <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center mb-4 shadow-2xl animate-pulse">
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                  </div>
                  <p className="font-black text-xl mb-1">عرض مجدول</p>
                  <p className="text-sm text-blue-300 font-medium">{new Date(vid.scheduledTime).toLocaleString('ar-EG', { dateStyle: 'long', timeStyle: 'short' })}</p>
                </div>
              )}
            </div>
            <div className="lg:col-span-3 p-12 flex flex-col">
              <div className="flex flex-col md:flex-row justify-between items-start mb-8 gap-4">
                <div className="text-right flex-1">
                  <h3 className="text-3xl font-black text-slate-900 mb-3 leading-tight tracking-tight">{vid.ytDetails?.title}</h3>
                  <div className="flex flex-wrap gap-2">
                    {vid.ytDetails?.tags.slice(0, 4).map(tag => (
                      <span key={tag} className="text-[10px] font-black text-red-600 bg-red-50 px-4 py-1.5 rounded-full border border-red-100">#{tag}</span>
                    ))}
                  </div>
                </div>
                {vid.isPublished ? (
                   <span className="bg-green-500 text-white text-[11px] font-black px-5 py-2 rounded-full flex items-center gap-2 shadow-xl shadow-green-100 uppercase tracking-wider">
                     <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                     Live Now
                   </span>
                ) : (
                  <span className="bg-blue-600 text-white text-[11px] font-black px-5 py-2 rounded-full flex items-center gap-2 shadow-xl shadow-blue-100 uppercase tracking-wider">
                    Scheduled
                  </span>
                )}
              </div>
              
              <div className="bg-slate-50 p-8 rounded-[2rem] mb-8 flex-1 border border-slate-100">
                <p className="text-[10px] font-black text-slate-400 mb-4 uppercase tracking-[0.2em]">YouTube Metadata (SEO)</p>
                <p className="text-slate-600 text-sm leading-relaxed whitespace-pre-wrap line-clamp-6 italic font-medium">"{vid.ytDetails?.description}"</p>
              </div>

              <div className="flex gap-4">
                <button 
                  disabled
                  className="flex-1 py-5 bg-slate-100 text-slate-400 rounded-2xl font-black text-lg cursor-not-allowed border border-slate-200"
                >
                  {vid.isPublished ? "تم رفع الفيديو" : "بانتظار وقت العرض"}
                </button>
                <a href={vid.url} download className="p-5 bg-slate-900 text-white rounded-2xl hover:bg-black transition-all shadow-lg hover:-translate-y-1">
                  <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>

      {videos.length === 0 && !isGenerating && (
        <div className="flex flex-col items-center justify-center py-40 bg-slate-50/50 rounded-[4rem] border-4 border-dashed border-slate-100">
           <div className="w-32 h-32 bg-white text-slate-200 rounded-full flex items-center justify-center mb-8 shadow-xl">
             <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
           </div>
           <p className="text-2xl font-black text-slate-300 italic tracking-tight">ابدأ بإنشاء محتوى سينمائي بجودة FHD</p>
        </div>
      )}
    </div>
  );
};

export default VideoView;
