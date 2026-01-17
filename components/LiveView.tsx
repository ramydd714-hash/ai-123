
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob } from '@google/genai';

const LiveView: React.FC = () => {
  const [isLive, setIsLive] = useState(false);
  const [transcription, setTranscription] = useState<string[]>([]);
  const [status, setStatus] = useState('جاهز للاتصال');
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const streamRef = useRef<MediaStream | null>(null);

  const decode = (base64: string) => {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes;
  };

  const decodeAudioData = async (
    data: Uint8Array,
    ctx: AudioContext,
    sampleRate: number,
    numChannels: number,
  ): Promise<AudioBuffer> => {
    const dataInt16 = new Int16Array(data.buffer);
    const frameCount = dataInt16.length / numChannels;
    const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

    for (let channel = 0; channel < numChannels; channel++) {
      const channelData = buffer.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) {
        channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
      }
    }
    return buffer;
  };

  const encode = (bytes: Uint8Array) => {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  const createBlob = (data: Float32Array): Blob => {
    const l = data.length;
    const int16 = new Int16Array(l);
    for (let i = 0; i < l; i++) {
      int16[i] = data[i] * 32768;
    }
    return {
      data: encode(new Uint8Array(int16.buffer)),
      mimeType: 'audio/pcm;rate=16000',
    };
  };

  const startSession = async () => {
    try {
      setStatus('جاري طلب الميكروفون...');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      setStatus('جاري الاتصال بـ Gemini...');
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
      
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            setIsLive(true);
            setStatus('نشط');
            if (audioContextRef.current && streamRef.current) {
              const source = audioContextRef.current.createMediaStreamSource(streamRef.current);
              const scriptProcessor = audioContextRef.current.createScriptProcessor(4096, 1, 1);
              
              scriptProcessor.onaudioprocess = (e) => {
                const inputData = e.inputBuffer.getChannelData(0);
                const pcmBlob = createBlob(inputData);
                sessionPromise.then(session => {
                  session.sendRealtimeInput({ media: pcmBlob });
                });
              };
              
              source.connect(scriptProcessor);
              scriptProcessor.connect(audioContextRef.current.destination);
            }
          },
          onmessage: async (message: LiveServerMessage) => {
            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData && outputContextRef.current) {
              const ctx = outputContextRef.current;
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              
              const audioBuffer = await decodeAudioData(decode(audioData), ctx, 24000, 1);
              const source = ctx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(ctx.destination);
              
              source.onended = () => sourcesRef.current.delete(source);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += audioBuffer.duration;
              sourcesRef.current.add(source);
            }

            if (message.serverContent?.outputTranscription) {
               setTranscription(prev => [...prev.slice(-10), `الذكاء الاصطناعي: ${message.serverContent!.outputTranscription!.text}`]);
            }
            if (message.serverContent?.inputTranscription) {
               setTranscription(prev => [...prev.slice(-10), `أنت: ${message.serverContent!.inputTranscription!.text}`]);
            }
          },
          onerror: (e) => {
            console.error('Live Error:', e);
            setStatus('خطأ في الاتصال');
            stopSession();
          },
          onclose: () => {
            setIsLive(false);
            setStatus('مغلق');
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
          inputAudioTranscription: {},
          outputAudioTranscription: {}
        }
      });

    } catch (err: any) {
      console.error(err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setStatus('تم رفض الوصول للميكروفون. يرجى تفعيله من إعدادات المتصفح.');
      } else {
        setStatus('فشل البدء: ' + (err.message || 'خطأ غير معروف'));
      }
      stopSession();
    }
  };

  const stopSession = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    
    if (audioContextRef.current?.state !== 'closed') {
      audioContextRef.current?.close();
    }
    if (outputContextRef.current?.state !== 'closed') {
      outputContextRef.current?.close();
    }
    
    sourcesRef.current.forEach(s => {
      try { s.stop(); } catch(e) {}
    });
    sourcesRef.current.clear();
    
    setIsLive(false);
    if (!status.includes('رفض')) {
      setStatus('جاهز للاتصال');
    }
  };

  useEffect(() => {
    return () => stopSession();
  }, []);

  return (
    <div className="flex flex-col items-center justify-center h-full p-8 bg-gradient-to-br from-indigo-50 to-white text-right">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl p-10 text-center border border-indigo-100">
        <div className={`w-24 h-24 mx-auto mb-6 rounded-full flex items-center justify-center transition-all duration-500 ${isLive ? 'bg-red-100 animate-pulse' : 'bg-blue-100'}`}>
          <svg className={`w-12 h-12 ${isLive ? 'text-red-500' : 'text-blue-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
          </svg>
        </div>

        <h2 className="text-3xl font-bold text-gray-900 mb-2">تحدث مباشرة مع الذكاء الاصطناعي</h2>
        <p className="text-gray-500 mb-8">دردشة صوتية طبيعية وسريعة مدعومة بتقنيات Gemini الصوتية</p>

        <div className="mb-10 px-6 py-4 bg-gray-50 rounded-2xl min-h-[120px] text-right border border-gray-100">
          <p className="text-xs uppercase font-bold text-gray-400 mb-2">النص المنسوخ</p>
          <div className="space-y-1">
            {transcription.length > 0 ? (
              transcription.map((t, i) => (
                <p key={i} className={`text-sm ${t.startsWith('أنت:') ? 'text-blue-600' : 'text-indigo-800 font-medium'}`}>{t}</p>
              ))
            ) : (
              <p className="text-gray-400 italic text-sm">في انتظار التحدث...</p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center gap-4">
          <button
            onClick={isLive ? stopSession : startSession}
            className={`w-full max-w-xs py-4 rounded-2xl font-bold text-lg transition-all shadow-lg ${
              isLive 
                ? 'bg-red-500 text-white hover:bg-red-600' 
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {isLive ? 'إنهاء الجلسة' : 'ابدأ التحدث الآن'}
          </button>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isLive ? 'bg-green-500' : status.includes('رفض') ? 'bg-red-500' : 'bg-gray-300'}`}></span>
            <span className={`text-sm font-medium ${status.includes('رفض') ? 'text-red-500' : 'text-gray-500'}`}>{status}</span>
          </div>
        </div>
      </div>

      <div className="mt-12 text-center text-gray-400 max-w-md">
        <p className="text-sm">تستخدم هذه الجلسة ترددات صوتية عالية الجودة لضمان تفاعل صوتي نقي وواضح.</p>
      </div>
    </div>
  );
};

export default LiveView;
