import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { Mic, AudioLines, Paperclip, ArrowUp, FileText, X } from 'lucide-react';
import { cn } from '../../utils/cn';

export const AgentInput = ({ onSubmit, isLoading, placeholder = "Describe your trip idea...", initialValue = "" }) => {
  const [inputValue, setInputValue] = useState(initialValue);
  
  React.useEffect(() => {
    if (initialValue) setInputValue(initialValue);
  }, [initialValue]);

  const [isTranscribing, setIsTranscribing] = useState(false);
  const recognitionRef = useRef(null);

  const fileInputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
    } else if (file) {
      alert("Only PDF files are supported for RAG upload.");
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const removeFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (inputValue.trim() || selectedFile) {
      onSubmit?.(inputValue, false, selectedFile);
      setInputValue('');
      removeFile();
    }
  };

  const toggleTranscription = () => {
    if (isTranscribing) {
      recognitionRef.current?.stop();
      setIsTranscribing(false);
      return;
    }

    try {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        alert("Speech recognition is not supported in this browser.");
        return;
      }
      
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-IN';
      
      let startText = inputValue;

      recognition.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        
        const currentInput = startText + (startText && finalTranscript ? ' ' : '') + finalTranscript;
        setInputValue(currentInput + (interimTranscript ? ' ' + interimTranscript : ''));
        
        if (finalTranscript) {
          startText = currentInput;
        }
      };

      recognition.onerror = (e) => {
        console.error('Transcription error:', e.error);
        setIsTranscribing(false);
      };

      recognition.onend = () => {
        setIsTranscribing(false);
      };

      recognition.start();
      recognitionRef.current = recognition;
      setIsTranscribing(true);
    } catch (e) {
      console.error(e);
      setIsTranscribing(false);
    }
  };

  const hasContent = !!(inputValue.trim() || selectedFile);

  return (
    <div className="group/input relative flex w-full flex-col gap-2">
      {/* File Preview Chip */}
      {selectedFile && (
        <motion.div
          initial={{ opacity: 0, y: 8, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="ml-3 flex items-center gap-2 self-start rounded-full border border-ink-900/10 bg-white/95 py-1.5 pl-2 pr-3 text-[12px] font-medium text-ink-700 shadow-card backdrop-blur"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rani-500/10 text-rani-500"><FileText size={13} /></span>
          <span className="max-w-[180px] truncate">{selectedFile.name}</span>
          <button type="button" onClick={removeFile} className="ml-1 rounded-full p-0.5 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-500" aria-label="Remove file">
            <X size={13} />
          </button>
        </motion.div>
      )}

      <div className="relative rounded-[26px] p-[1.5px]">
        {/* Animated conic glow — brightens on focus */}
        <span className="conic-ring absolute inset-0 rounded-[26px] opacity-40 transition-opacity duration-500 group-focus-within/input:opacity-100" />
        <span className="conic-ring absolute -inset-1 rounded-[30px] opacity-0 blur-xl transition-opacity duration-500 group-focus-within/input:opacity-40" />

        {/* Main Input Form */}
        <form
          onSubmit={handleSubmit}
          className="relative z-10 flex w-full flex-col rounded-[25px] bg-white/95 p-2 shadow-[0_20px_50px_-20px_rgba(10,16,41,0.35)] backdrop-blur-xl"
        >
          <div className="relative flex w-full items-center">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={isTranscribing ? "Listening…" : placeholder}
              className="w-full border-none bg-transparent px-4 py-3 pr-12 text-[15.5px] text-ink-900 outline-none placeholder:text-ink-400"
            />
            {/* Transcription Mic Button (Inside Input) */}
            <button
              type="button"
              onClick={toggleTranscription}
              className={cn(
                "absolute right-2 flex h-[34px] w-[34px] items-center justify-center rounded-full transition-all",
                isTranscribing ? "bg-rani-500 text-white shadow-[0_0_0_6px_rgba(224,69,123,0.18)]" : "text-ink-500 hover:bg-ink-900/5 hover:text-ink-900"
              )}
              title="Dictate message"
            >
              {isTranscribing && <span className="absolute inset-0 animate-ping-soft rounded-full bg-rani-500/50" />}
              <Mic size={17} strokeWidth={isTranscribing ? 2.2 : 1.8} className="relative" />
            </button>
          </div>

          <div className="mt-1 flex items-center justify-between border-t border-ink-900/[0.06] px-2 pb-0.5 pt-2">
            <input type="file" accept="application/pdf" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
            <button type="button" onClick={handleUploadClick} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold text-ink-500 transition-colors hover:bg-ink-900/5 hover:text-ink-900">
              <Paperclip size={14} strokeWidth={2} />
              <span>Attach PDF</span>
            </button>

            <div className="flex items-center gap-1.5">
              {/* Voice Agent Trigger Button */}
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); onSubmit?.("", true); }}
                className="group/voice flex h-[38px] items-center gap-2 rounded-full bg-gradient-to-r from-peacock-500/10 to-peacock-400/10 pl-2.5 pr-3.5 text-[12px] font-semibold text-peacock-700 transition-all hover:from-peacock-500 hover:to-peacock-400 hover:text-white hover:shadow-glow-teal"
                title="Start Full Voice Agent"
              >
                <AudioLines size={18} strokeWidth={2} className="transition-transform group-hover/voice:scale-110" />
                <span className="hidden sm:inline">Voice</span>
              </button>

              {isLoading ? (
                <button
                  type="button"
                  onClick={(e) => { e.preventDefault(); onSubmit?.(null, false, null, true); }}
                  className="ml-0.5 flex h-[38px] w-[38px] items-center justify-center rounded-full bg-ink-900 text-white shadow-md transition-all duration-300 hover:scale-105"
                  title="Stop generating"
                >
                  <div className="h-3 w-3 rounded-[2px] bg-white"></div>
                </button>
              ) : (
                <motion.button
                  type="submit"
                  disabled={!hasContent}
                  whileTap={hasContent ? { scale: 0.88 } : undefined}
                  className={cn(
                    "ml-0.5 flex h-[38px] w-[38px] items-center justify-center rounded-full transition-all duration-300",
                    hasContent
                      ? "bg-saffron-gradient text-white shadow-glow hover:scale-105"
                      : "cursor-not-allowed bg-ink-900/[0.06] text-ink-300"
                  )}
                  aria-label="Send"
                >
                  <ArrowUp size={18} strokeWidth={2.4} />
                </motion.button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
