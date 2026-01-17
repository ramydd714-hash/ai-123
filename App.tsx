
import React, { useState } from 'react';
import { AppMode } from './types';
import ChatView from './components/ChatView';
import ImageView from './components/ImageView';
import VideoView from './components/VideoView';
import LiveView from './components/LiveView';
import Sidebar from './components/Sidebar';

const App: React.FC = () => {
  const [activeMode, setActiveMode] = useState<AppMode>(AppMode.CHAT);

  const renderContent = () => {
    switch (activeMode) {
      case AppMode.CHAT:
        return <ChatView />;
      case AppMode.IMAGE:
        return <ImageView />;
      case AppMode.VIDEO:
        return <VideoView />;
      case AppMode.LIVE:
        return <LiveView />;
      default:
        return <ChatView />;
    }
  };

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar activeMode={activeMode} onModeChange={setActiveMode} />
      <main className="flex-1 h-full bg-white relative overflow-auto">
        {renderContent()}
      </main>
    </div>
  );
};

export default App;
