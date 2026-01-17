
import React, { useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { GeneratedImage } from '../types';

const ImageView: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [images, setImages] = useState<GeneratedImage[]>([]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;

    setIsGenerating(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: { parts: [{ text: prompt }] },
        config: { imageConfig: { aspectRatio: "1:1" } }
      });

      let foundImage = false;
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          const imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          const newImage: GeneratedImage = {
            id: Date.now().toString(),
            url: imageUrl,
            prompt: prompt,
            timestamp: Date.now()
          };
          setImages(prev => [newImage, ...prev]);
          foundImage = true;
          break;
        }
      }
      
      if (!foundImage) alert("لم يتم إنشاء أي صورة. حاول استخدام وصف مختلف.");
      setPrompt('');
    } catch (error) {
      console.error('Image Error:', error);
      alert('فشل إنشاء الصورة. تأكد من أن الوصف يتبع إرشادات السلامة.');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="p-8 max-w-6xl mx-auto h-full overflow-y-auto text-right">
      <div className="mb-10 text-center">
        <h2 className="text-3xl font-bold text-gray-900 mb-2">استوديو الصور</h2>
        <p className="text-gray-500">حول كلماتك إلى لوحات فنية مذهلة مع Gemini 2.5</p>
      </div>

      <form onSubmit={handleGenerate} className="mb-12">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="مدينة مستقبلية مع سيارات طائرة وأضواء نيون، بأسلوب الفن الرقمي..."
              className="w-full bg-white border border-gray-200 rounded-2xl p-4 min-h-[100px] focus:ring-2 focus:ring-blue-500 outline-none transition-all shadow-sm text-right"
            />
          </div>
          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="bg-slate-900 text-white px-8 py-4 rounded-2xl font-bold hover:bg-black disabled:bg-gray-300 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 h-fit"
          >
            {isGenerating ? (
              <>
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                جاري الإنشاء...
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
                توليد الصورة
              </>
            )}
          </button>
        </div>
      </form>

      {images.length === 0 && !isGenerating && (
        <div className="flex flex-col items-center justify-center py-20 border-2 border-dashed border-gray-200 rounded-3xl">
          <div className="bg-gray-100 p-4 rounded-full mb-4">
            <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <p className="text-gray-500 font-medium">سيتم عرض ابتكاراتك هنا</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 pb-12">
        {images.map((img) => (
          <div key={img.id} className="group bg-white rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-all border border-gray-100">
            <div className="aspect-square relative overflow-hidden bg-gray-100">
              <img src={img.url} alt={img.prompt} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <button 
                onClick={() => {
                  const link = document.createElement('a');
                  link.href = img.url;
                  link.download = `gemini-gen-${img.id}.png`;
                  link.click();
                }}
                className="absolute top-4 left-4 bg-white/90 p-2 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity shadow-sm hover:bg-white"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
              </button>
            </div>
            <div className="p-4 text-right">
              <p className="text-sm text-gray-700 font-medium line-clamp-2">{img.prompt}</p>
              <p className="text-[10px] text-gray-400 mt-2 uppercase tracking-wider">{new Date(img.timestamp).toLocaleDateString('ar-EG')}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ImageView;
