(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'everyday-english-lab.completed.v1';
  const synth = window.speechSynthesis;
  const state = {
    lessonIndex: 0,
    lineIndex: 0,
    speechToken: 0,
    voices: [],
    completed: readCompleted(),
    recorder: null,
    stream: null,
    chunks: [],
    recordingUrl: null,
  };

  function readCompleted() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(stored)
        ? [...new Set(stored.filter((index) => Number.isInteger(index) && index >= 0 && index < lessons.length))]
        : [];
    } catch {
      return [];
    }
  }

  function saveCompleted() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.completed));
    } catch {
      setStatus('Progress could not be saved in this browser.');
    }
  }

  function setStatus(message) {
    $('status').textContent = message;
  }

  function stopSpeech() {
    state.speechToken += 1;
    if (synth) synth.cancel();
  }

  function refreshVoices() {
    if (!synth) return;
    const previous = $('voice').value;
    state.voices = synth.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith('en'));
    const options = [new Option('System default', '')];
    state.voices.forEach((voice, index) => {
      options.push(new Option(`${voice.name} (${voice.lang})`, String(index)));
    });
    $('voice').replaceChildren(...options);
    const matchingIndex = state.voices.findIndex((voice) => voice.voiceURI === previous);
    const usIndex = state.voices.findIndex((voice) => voice.lang.toLowerCase() === 'en-us');
    $('voice').value = matchingIndex >= 0 ? String(matchingIndex) : usIndex >= 0 ? String(usIndex) : '';
  }

  function renderLibrary() {
    const query = $('search').value.trim().toLowerCase();
    const list = $('library-list');
    list.replaceChildren();
    let visible = 0;

    lessons.forEach((lesson, index) => {
      const searchable = `${lesson[0]} ${lesson[1]}`.toLowerCase();
      if (!searchable.includes(query)) return;
      visible += 1;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `lesson${index === state.lessonIndex ? ' selected' : ''}`;
      button.setAttribute('aria-current', index === state.lessonIndex ? 'true' : 'false');
      button.append(document.createTextNode(`${lesson[0]} · ${lesson[1]}`));
      if (state.completed.includes(index)) {
        const check = document.createElement('span');
        check.className = 'lesson-check';
        check.textContent = '✓';
        check.setAttribute('aria-label', 'Completed');
        button.append(check);
      }
      button.addEventListener('click', () => {
        stopSpeech();
        state.lessonIndex = index;
        state.lineIndex = 0;
        render();
      });
      list.append(button);
    });

    if (!visible) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'No lessons match your search.';
      list.append(empty);
    }

    const completedCount = state.completed.length;
    const percent = Math.round((completedCount / lessons.length) * 100);
    $('lesson-total').textContent = `${lessons.length} lessons`;
    $('completion-summary').textContent = `${completedCount} of ${lessons.length} lessons completed`;
    $('progress').max = lessons.length;
    $('progress').value = completedCount;
    $('progress-label').textContent = `${percent}%`;
  }

  function renderLines() {
    const container = $('lines');
    container.replaceChildren();
    const currentLesson = lessons[state.lessonIndex];
    currentLesson[3].forEach(([english, chinese], index) => {
      const item = document.createElement('div');
      item.className = `line${index === state.lineIndex ? ' active' : ''}`;
      item.tabIndex = 0;
      item.setAttribute('role', 'button');
      item.setAttribute('aria-label', `Play sentence ${index + 1}: ${english}`);
      const speaker = document.createElement('span');
      speaker.className = 'speaker';
      speaker.textContent = index % 2 === 0 ? 'A' : 'B';
      const words = document.createElement('span');
      words.className = 'english';
      words.textContent = english;
      item.append(speaker, words);
      if ($('show-translation').checked) {
        const translation = document.createElement('span');
        translation.className = 'translation';
        translation.lang = 'zh-CN';
        translation.textContent = chinese;
        item.append(translation);
      }
      const selectLine = () => {
        stopSpeech();
        state.lineIndex = index;
        renderLines();
      };
      item.addEventListener('click', selectLine);
      item.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectLine();
        }
      });
      container.append(item);
    });
  }

  function render() {
    const currentLesson = lessons[state.lessonIndex];
    $('category').textContent = currentLesson[0].toUpperCase();
    $('lesson-title').textContent = currentLesson[1];
    $('tip').textContent = currentLesson[2];
    $('mark-complete').textContent = state.completed.includes(state.lessonIndex)
      ? 'Lesson completed ✓'
      : 'Mark lesson complete';
    renderLines();
    renderLibrary();
  }

  function speak(playDialogue = false) {
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      setStatus('Speech playback is not available in this browser. Try a recent version of Chrome, Edge, or Safari.');
      return;
    }

    stopSpeech();
    const token = state.speechToken;
    setStatus(playDialogue ? 'Playing dialogue…' : 'Playing sentence…');

    const playCurrentLine = () => {
      if (token !== state.speechToken) return;
      const utterance = new SpeechSynthesisUtterance(lessons[state.lessonIndex][3][state.lineIndex][0]);
      utterance.lang = 'en-US';
      utterance.rate = Number($('rate').value);
      const voiceIndex = $('voice').value;
      if (voiceIndex !== '') utterance.voice = state.voices[Number(voiceIndex)] || null;
      utterance.onend = () => {
        if (token !== state.speechToken) return;
        if (playDialogue && state.lineIndex < lessons[state.lessonIndex][3].length - 1) {
          state.lineIndex += 1;
          renderLines();
          window.setTimeout(playCurrentLine, 350);
        } else if (!playDialogue && $('repeat').checked) {
          window.setTimeout(playCurrentLine, 650);
        } else {
          setStatus('Playback finished. Try saying the sentence aloud.');
        }
      };
      utterance.onerror = (event) => {
        if (token === state.speechToken && event.error !== 'canceled' && event.error !== 'interrupted') {
          setStatus(`Speech playback stopped: ${event.error}.`);
        }
      };
      synth.speak(utterance);
    };

    playCurrentLine();
  }

  function stopRecordingTracks() {
    if (state.stream) {
      state.stream.getTracks().forEach((track) => track.stop());
      state.stream = null;
    }
  }

  function recordingExtension(mimeType) {
    if (mimeType.includes('mp4')) return 'm4a';
    if (mimeType.includes('ogg')) return 'ogg';
    return 'webm';
  }

  function handleRecordingStopped() {
    stopRecordingTracks();
    $('start-recording').disabled = false;
    $('stop-recording').disabled = true;
    if (!state.chunks.length) {
      setStatus('No audio was captured. Please try recording again.');
      return;
    }
    if (state.recordingUrl) URL.revokeObjectURL(state.recordingUrl);
    const mimeType = state.recorder.mimeType || state.chunks[0].type || 'audio/webm';
    const blob = new Blob(state.chunks, { type: mimeType });
    state.recordingUrl = URL.createObjectURL(blob);
    $('recording-playback').src = state.recordingUrl;
    $('recording-playback').hidden = false;
    const download = $('save-recording');
    download.href = state.recordingUrl;
    download.download = `everyday-english-practice.${recordingExtension(mimeType)}`;
    download.hidden = false;
    setStatus('Recording ready. Play it here or download it to keep a copy.');
  }

  async function startRecording() {
    stopSpeech();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatus('Recording is not supported in this browser. Use a recent browser over HTTPS or localhost.');
      return;
    }

    $('start-recording').disabled = true;
    $('save-recording').hidden = true;
    try {
      state.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find((type) => MediaRecorder.isTypeSupported?.(type));
      state.recorder = preferredType ? new MediaRecorder(state.stream, { mimeType: preferredType }) : new MediaRecorder(state.stream);
      state.chunks = [];
      state.recorder.addEventListener('dataavailable', (event) => {
        if (event.data.size > 0) state.chunks.push(event.data);
      });
      state.recorder.addEventListener('stop', handleRecordingStopped, { once: true });
      state.recorder.start();
      $('stop-recording').disabled = false;
      setStatus('Recording… Speak clearly, then select Stop recording.');
    } catch (error) {
      stopRecordingTracks();
      $('start-recording').disabled = false;
      const denied = error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError';
      setStatus(denied
        ? 'Microphone permission was not granted. Allow microphone access in your browser and try again.'
        : 'Could not start the microphone. Check browser support and try again over HTTPS or localhost.');
    }
  }

  $('search').addEventListener('input', renderLibrary);
  $('show-translation').addEventListener('change', renderLines);
  $('play-sentence').addEventListener('click', () => speak());
  $('play-dialogue').addEventListener('click', () => {
    state.lineIndex = 0;
    renderLines();
    speak(true);
  });
  $('stop-speech').addEventListener('click', () => {
    stopSpeech();
    setStatus('Playback stopped.');
  });
  $('previous').addEventListener('click', () => {
    stopSpeech();
    state.lineIndex = Math.max(0, state.lineIndex - 1);
    renderLines();
  });
  $('next').addEventListener('click', () => {
    stopSpeech();
    state.lineIndex = Math.min(lessons[state.lessonIndex][3].length - 1, state.lineIndex + 1);
    renderLines();
  });
  $('mark-complete').addEventListener('click', () => {
    if (!state.completed.includes(state.lessonIndex)) state.completed.push(state.lessonIndex);
    saveCompleted();
    render();
    setStatus('Lesson progress saved on this device.');
  });
  $('start-recording').addEventListener('click', startRecording);
  $('stop-recording').addEventListener('click', () => {
    if (state.recorder?.state === 'recording') state.recorder.stop();
  });
  window.addEventListener('beforeunload', () => {
    stopRecordingTracks();
    if (state.recordingUrl) URL.revokeObjectURL(state.recordingUrl);
  });

  if (synth) {
    refreshVoices();
    synth.addEventListener?.('voiceschanged', refreshVoices);
    synth.onvoiceschanged = refreshVoices;
  } else {
    $('voice').disabled = true;
    $('play-sentence').disabled = true;
    $('play-dialogue').disabled = true;
  }

  render();
})();
