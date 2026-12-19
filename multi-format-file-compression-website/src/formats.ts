export const formats=['jpg jpeg png webp avif','pdf','mp4 mov webm avi mkv','mp3 wav flac m4a ogg'].map(s=>s.split(' '));
export const category=(ext:string)=>formats.findIndex(group=>group.includes(ext));
export const limit=200*1024*1024;