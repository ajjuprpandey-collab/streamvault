'use client';

import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { 
  Play, Pause, Volume2, VolumeX, Maximize, Minimize, 
  Settings, RotateCcw, PlayCircle, Subtitles, HelpCircle 
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';

interface Chapter {
  title: string;
  timestamp: number;
}

interface VideoPlayerProps {
  videoId: string;
  src: string; // Mux HLS .m3u8 link
  chapters?: Chapter[];
  onVideoEnded?: () => void;
}

export default function VideoPlayer({ videoId, src, chapters = [], onVideoEnded }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [qualityLevels, setQualityLevels] = useState<any[]>([]);
  const [currentQuality, setCurrentQuality] = useState(-1);
  const [showSettings, setShowSettings] = useState(false);
  const [isTheatreMode, setIsTheatreMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [autoPlayNext, setAutoPlayNext] = useState(false);
  const [showControls, setShowControls] = useState(true);
  
  const hlsRef = useRef<Hls | null>(null);
  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastLoggedTimeRef = useRef<number>(0);

  // Initialize Video HLS stream
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (Hls.isSupported()) {
      const hls = new Hls({
        capLevelToPlayerSize: true,
      });
      hlsRef.current = hls;

      hls.loadSource(src);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        setQualityLevels(data.levels);
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
        setCurrentQuality(data.level);
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Native Safari fallback
      video.src = src;
    }

    // Auto resume progress from local storage
    const savedProgress = localStorage.getItem(`watch_progress:${videoId}`);
    if (savedProgress) {
      video.currentTime = parseFloat(savedProgress);
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
      }
    };
  }, [src, videoId]);

  // Periodic watch progress reporter (runs every 30 seconds)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const interval = setInterval(async () => {
      if (isPlaying && video.currentTime - lastLoggedTimeRef.current >= 30) {
        try {
          await apiClient.post(`/videos/${videoId}/progress`, {
            progressSeconds: Math.floor(video.currentTime),
            duration: Math.floor(video.duration),
          });
          lastLoggedTimeRef.current = video.currentTime;
          localStorage.setItem(`watch_progress:${videoId}`, video.currentTime.toString());
        } catch (e) {
          console.error('Error logging watch progress:', e);
        }
      }
    }, 10000); // Check progress limits periodically

    return () => {
      clearInterval(interval);
      // Log final watch progress on unmount
      if (video.currentTime > 0) {
        apiClient.post(`/videos/${videoId}/progress`, {
          progressSeconds: Math.floor(video.currentTime),
          duration: Math.floor(video.duration || 1),
        }).catch(() => {});
        localStorage.setItem(`watch_progress:${videoId}`, video.currentTime.toString());
      }
    };
  }, [isPlaying, videoId]);

  // Keyboard controls listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      // Skip if typing in comments or search bars
      if (activeEl?.tagName === 'INPUT' || activeEl?.tagName === 'TEXTAREA') return;

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'm':
          toggleMute();
          break;
        case 'f':
          toggleFullscreen();
          break;
        case 'arrowright':
          seek(10);
          break;
        case 'arrowleft':
          seek(-10);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, isMuted, isFullscreen]);

  // Controls overlay auto-hide trigger
  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 3000);
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
    } else {
      video.play();
      setIsPlaying(true);
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const video = videoRef.current;
    if (!video) return;

    video.volume = val;
    setVolume(val);
    setIsMuted(val === 0);
  };

  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + seconds));
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = val;
    setCurrentTime(val);
  };

  const changeRate = (rate: number) => {
    const video = videoRef.current;
    if (!video) return;

    video.playbackRate = rate;
    setPlaybackRate(rate);
    setShowSettings(false);
  };

  const changeQuality = (levelIndex: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
      setCurrentQuality(levelIndex);
    }
    setShowSettings(false);
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;

    if (!document.fullscreenElement) {
      container.requestFullscreen().then(() => setIsFullscreen(true));
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false));
    }
  };

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch (e) {
      console.error('PiP API failed:', e);
    }
  };

  const formatTime = (secs: number) => {
    const minutes = Math.floor(secs / 60);
    const seconds = Math.floor(secs % 60);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  // Mobile double-tap helper logic
  const handleDoubleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left; // x position within element
    const midpoint = rect.width / 2;

    if (x < midpoint) {
      seek(-10); // seek back 10s
    } else {
      seek(10); // seek forward 10s
    }
  };

  return (
    <div 
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      className={`relative group bg-black overflow-hidden select-none transition-all duration-300 rounded-2xl border border-zinc-800 ${
        isTheatreMode && !isFullscreen ? 'w-screen aspect-[21/9] left-1/2 right-1/2 -ml-[50vw] -mr-[50vw]' : 'w-full aspect-video'
      }`}
    >
      <video
        ref={videoRef}
        onClick={togglePlay}
        onDoubleClick={handleDoubleTap}
        onTimeUpdate={() => videoRef.current && setCurrentTime(videoRef.current.currentTime)}
        onDurationChange={() => videoRef.current && setDuration(videoRef.current.duration)}
        onEnded={() => {
          setIsPlaying(false);
          if (onVideoEnded) onVideoEnded();
        }}
        className="w-full h-full object-contain"
        playsInline
      />

      {/* Branded Watermark overlay */}
      <div className="absolute top-4 left-6 pointer-events-none opacity-40 text-sm font-bold tracking-widest text-white/50">
        STREAM<span className="text-violet-500">VAULT</span>
      </div>

      {/* Custom Controls HUD Container */}
      <div className={`absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/90 via-black/40 to-transparent transition-opacity duration-300 flex flex-col gap-3 ${
        showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}>
        
        {/* Progress Bar / Seek slider */}
        <div className="relative w-full flex items-center group/slider">
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={handleSeekChange}
            className="w-full h-1 bg-zinc-700 accent-violet-600 rounded-lg appearance-none cursor-pointer group-hover/slider:h-1.5 transition-all"
          />
          
          {/* Chapter markers overlay */}
          {chapters.map((chapter, index) => {
            const pct = (chapter.timestamp / duration) * 100;
            return (
              <div 
                key={index} 
                style={{ left: `${pct}%` }} 
                className="absolute top-0 bottom-0 w-0.5 bg-black/60 cursor-pointer"
                title={chapter.title}
                onClick={() => seek(chapter.timestamp - currentTime)}
              />
            );
          })}
        </div>

        {/* Buttons Panel HUD */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4 text-white">
            <button onClick={togglePlay} className="hover:text-violet-400 transition-colors">
              {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
            </button>

            {/* Volume Panel */}
            <div className="flex items-center gap-1 group/volume">
              <button onClick={toggleMute} className="hover:text-violet-400 transition-colors">
                {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-0 group-hover/volume:w-16 h-1 accent-violet-600 bg-zinc-700 rounded appearance-none cursor-pointer transition-all"
              />
            </div>

            {/* Timestamps */}
            <span className="text-xs text-zinc-300 font-mono select-none">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-4 text-white">
            {/* Picture in Picture */}
            <button onClick={togglePiP} className="hover:text-violet-400 transition-colors hidden sm:block">
              <Subtitles size={18} />
            </button>

            {/* Theatre mode toggle */}
            <button 
              onClick={() => setIsTheatreMode(!isTheatreMode)} 
              className="hover:text-violet-400 transition-colors text-xs font-semibold uppercase px-2 py-0.5 border border-zinc-700 rounded hidden md:block"
            >
              Theatre
            </button>

            {/* Quality Settings Panel */}
            <div className="relative">
              <button onClick={() => setShowSettings(!showSettings)} className="hover:text-violet-400 transition-colors">
                <Settings size={18} />
              </button>

              {showSettings && (
                <div className="absolute bottom-8 right-0 glass-panel p-3 rounded-lg flex flex-col gap-2 min-w-[140px] text-xs shadow-2xl z-50">
                  <div className="font-bold border-b border-zinc-800 pb-1 text-zinc-400">Quality</div>
                  <button onClick={() => changeQuality(-1)} className={`text-left p-1 rounded ${currentQuality === -1 ? 'text-violet-400 bg-violet-500/10' : 'hover:bg-zinc-800'}`}>Auto</button>
                  {qualityLevels.map((lvl, index) => (
                    <button 
                      key={index} 
                      onClick={() => changeQuality(index)} 
                      className={`text-left p-1 rounded ${currentQuality === index ? 'text-violet-400 bg-violet-500/10' : 'hover:bg-zinc-800'}`}
                    >
                      {lvl.height}p
                    </button>
                  ))}
                  
                  <div className="font-bold border-b border-zinc-800 pt-1 pb-1 text-zinc-400">Speed</div>
                  {[0.5, 1, 1.5, 2].map((rate) => (
                    <button 
                      key={rate} 
                      onClick={() => changeRate(rate)} 
                      className={`text-left p-1 rounded ${playbackRate === rate ? 'text-violet-400 bg-violet-500/10' : 'hover:bg-zinc-800'}`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Fullscreen */}
            <button onClick={toggleFullscreen} className="hover:text-violet-400 transition-colors">
              {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
