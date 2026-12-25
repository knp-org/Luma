import { useState, useEffect, useRef, useMemo, memo } from 'react';
import { Song, Playlist } from '../types';
import { sortLibrary, type LibrarySort } from '../utils/librarySort';
import { AlbumArt } from './AlbumArt';
import { GlassButton, GlassHeading, GlassEmptyState, GlassSkeleton, GlassSearch, GlassSelect, GlassCard, GlassCheckbox, IconX } from '@knp-org/liquid-glass-ui';
import { IconPlaySolid, IconMoreVertical, IconInfo, IconPlus, IconMusicNote, IconNextTrack, IconQueue, IconShuffle, IconChevronLeft } from '@knp-org/liquid-glass-ui';

interface LibraryProps {
    songs: Song[];
    loading: boolean;
    currentSong: Song | null;
    isPlaying: boolean;
    playlists: Playlist[];
    menuOpenFor: string | null;
    onPlaySong: (song: Song, context?: Song[]) => void;
    onQueue: (song: Song, next?: boolean) => void;
    onMenuToggle: (path: string | null) => void;
    onAddToPlaylist: (playlistName: string, songPath: string, keepOpen?: boolean) => void;
    onShowSongInfo: (song: Song) => void;
    onGoToSettings: () => void;
    title?: string;
    emptyMessage?: string;
    showSyncButton?: boolean;
}

export function Library({
    songs,
    loading,
    currentSong,
    isPlaying,
    playlists,
    menuOpenFor,
    onPlaySong,
    onQueue,
    onMenuToggle,
    onAddToPlaylist,
    onShowSongInfo,
    onGoToSettings,
    title = "Your Library",
    emptyMessage = "No songs in your library",
    showSyncButton = true,
}: LibraryProps) {
    const [scrollTop, setScrollTop] = useState(0);
    const [viewportHeight, setViewportHeight] = useState(640);
    const [focusedPath, setFocusedPath] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [sort, setSort] = useState<LibrarySort>('default');
    const searchInput = useRef<HTMLInputElement>(null);
    const sortedSongs = useMemo(() => sortLibrary(songs, sort), [songs, sort]);
    const scrollRef = useRef<HTMLDivElement>(null);

    const filteredSongs = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        return sortedSongs.filter(song => !query || [song.title, song.artist, song.album, song.path].some(value => value?.toLowerCase().includes(query)));
    }, [sortedSongs, searchQuery]);

    const latest = useRef({ onPlaySong, onQueue, onMenuToggle, onAddToPlaylist, onShowSongInfo, filteredSongs, menuOpenFor });
    latest.current = { onPlaySong, onQueue, onMenuToggle, onAddToPlaylist, onShowSongInfo, filteredSongs, menuOpenFor };
    // Stable handlers let memoized rows skip unrelated playback-clock updates.
    const actions = useMemo(() => ({
        onPlay: (song: Song) => latest.current.onPlaySong(song, latest.current.filteredSongs),
        onQueue: (song: Song, next: boolean) => { latest.current.onQueue(song, next); latest.current.onMenuToggle(null); },
        onMenuToggle: (song: Song) => latest.current.onMenuToggle(latest.current.menuOpenFor === song.path ? null : song.path),
        onAddToPlaylist: (song: Song, name: string, keepOpen?: boolean) => latest.current.onAddToPlaylist(name, song.path, keepOpen),
        onShowInfo: (song: Song) => latest.current.onShowSongInfo(song),
    }), []);
    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
        setScrollTop(0);
    }, [songs.length, searchQuery, title, sort]);
    useEffect(() => {
        const node = scrollRef.current;
        if (!node) return;
        const observer = new ResizeObserver(() => setViewportHeight(node.clientHeight));
        observer.observe(node);
        setViewportHeight(node.clientHeight || 640);
        return () => observer.disconnect();
    }, []);
    const rowHeight = 70;
    const first = Math.max(0, Math.min(filteredSongs.length - 1, Math.floor(scrollTop / rowHeight) - 6));
    const last = Math.min(filteredSongs.length, first + Math.ceil(viewportHeight / rowHeight) + 12);
    const visibleIndices = Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i);
    // Keep an open menu or keyboard focus mounted while its row scrolls away.
    for (const path of [menuOpenFor, focusedPath]) {
        const index = path ? filteredSongs.findIndex(song => song.path === path) : -1;
        if (index >= 0 && !visibleIndices.includes(index)) visibleIndices.push(index);
    }
    visibleIndices.sort((a, b) => a - b);

    const playable = useMemo(() => filteredSongs.filter(song => !song.missing), [filteredSongs]);
    const totalSeconds = useMemo(() => filteredSongs.reduce((sum, song) => sum + (song.duration_seconds || 0), 0), [filteredSongs]);
    const playAll = () => { if (playable.length) onPlaySong(playable[0], playable); };
    const shuffleAll = () => {
        if (!playable.length) return;
        const shuffled = [...playable];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        onPlaySong(shuffled[0], shuffled);
    };
    const countLabel = searchQuery
        ? `${filteredSongs.length.toLocaleString()} of ${songs.length.toLocaleString()} songs`
        : `${songs.length.toLocaleString()} ${songs.length === 1 ? 'song' : 'songs'}`;

    return (
        <>
            <header className="luma-library-header">
                <div className="luma-library-title">
                    <div className="min-w-0">
                        <GlassHeading as="h1" className="luma-page-title">{title}</GlassHeading>
                        <p className="luma-page-meta">{countLabel}{totalSeconds > 0 && <> · {formatTotalDuration(totalSeconds)}</>}</p>
                    </div>
                    {songs.length > 0 && <div className="luma-library-actions">
                        <GlassButton type="button" variant="primary" onClick={playAll} disabled={!playable.length}><IconPlaySolid size={16} fill="currentColor" />Play</GlassButton>
                        <GlassButton type="button" variant="secondary" onClick={shuffleAll} disabled={!playable.length}><IconShuffle size={18} variant="on" />Shuffle</GlassButton>
                    </div>}
                </div>
                <div className="luma-library-tools">
                    <div className="luma-search">
                        <GlassSearch ref={searchInput} aria-label="Search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search songs, artists, albums…" />
                        {searchQuery && <GlassButton variant="ghost" shape="circle" type="button" aria-label="Clear search" title="Clear search" onClick={() => { setSearchQuery(''); searchInput.current?.focus(); }}><IconX size={16} /></GlassButton>}
                    </div>
                    <div className="luma-sort" role="group" aria-label="Sort songs">
                        <GlassSelect label="Sort by" value={sort} onChange={value => setSort(value as LibrarySort)}
                            options={[{value:'default', label:'Library order'}, {value:'title', label:'Title A–Z'}, {value:'artist', label:'Artist A–Z'}, {value:'album', label:'Album'}, {value:'recent', label:'Recently added'}]} />
                    </div>
                </div>
            </header>

            <div ref={scrollRef} className="luma-song-scroll flex-1 overflow-y-auto px-4 pb-4 luma-scroll"
                onScroll={event => setScrollTop(event.currentTarget.scrollTop)}
                onFocusCapture={event => setFocusedPath((event.target as HTMLElement).closest<HTMLElement>('[data-song-path]')?.dataset.songPath ?? null)}
                onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusedPath(null); }}>
                {loading ? (
                    <div className="flex flex-col gap-3 pt-4">
                        <GlassSkeleton height="56px" />
                        <GlassSkeleton height="56px" />
                        <GlassSkeleton height="56px" />
                    </div>
                ) : songs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-64 gap-4 luma-text-2">
                        <GlassEmptyState
                            icon={<IconMusicNote size={48} />}
                            title="No Songs"
                            description={emptyMessage}
                            action={showSyncButton ? (
                                <GlassButton onClick={onGoToSettings} variant="primary">
                                    Go to settings to sync
                                </GlassButton>
                            ) : undefined}
                        />
                    </div>
                ) : (<>
                    {filteredSongs.length > 0 && <div className="luma-song-columns" aria-hidden="true">
                        <span className="luma-song-columns-title">Title</span>
                        <span className="luma-song-album">Album</span>
                        <span className="luma-song-time">Time</span>
                        <span className="luma-song-menu" />
                    </div>}
                    <div role="list" aria-label={title} style={{ position: 'relative', height: filteredSongs.length * rowHeight + 128 }}>
                        {visibleIndices.map(index => {
                            const song = filteredSongs[index];
                            return (
                                <div key={song.path} role="listitem" aria-setsize={filteredSongs.length} aria-posinset={index + 1}
                                    data-song-path={song.path}
                                    style={{ position: 'absolute', top: index * rowHeight, left: 0, right: 0, height: rowHeight - 4, zIndex: menuOpenFor === song.path ? 40 : undefined }}>
                                    <SongRow song={song} isCurrent={currentSong?.path === song.path}
                                        isPlaying={currentSong?.path === song.path && isPlaying}
                                        menuOpen={menuOpenFor === song.path} playlists={playlists} {...actions} />
                                </div>
                            );
                        })}
                        {filteredSongs.length === 0 && <p className="p-6 luma-text-2">No matching songs</p>}
                    </div>
                </>)}
            </div>
        </>
    );
}

function formatTotalDuration(seconds: number) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    return hours > 0 ? `${hours} hr ${minutes} min` : `${minutes} min`;
}

interface SongRowProps {
    song: Song;
    isCurrent: boolean;
    isPlaying: boolean;
    menuOpen: boolean;
    playlists: Playlist[];
    onPlay: (song: Song) => void;
    onQueue: (song: Song, next: boolean) => void;
    onMenuToggle: (song: Song) => void;
    onAddToPlaylist: (song: Song, playlistName: string, keepOpen?: boolean) => void;
    onShowInfo: (song: Song) => void;
}

const SongRow = memo(({
    song,
    isCurrent,
    isPlaying,
    menuOpen,
    playlists,
    onPlay,
    onQueue,
    onMenuToggle,
    onAddToPlaylist,
    onShowInfo,
}: SongRowProps) => {
    const [showSubmenu, setShowSubmenu] = useState(false);

    useEffect(() => {
        if (!menuOpen) setShowSubmenu(false);
    }, [menuOpen]);

    const displayTitle = song.title || song.path.split('/').pop();
    return (
        <div
            onClick={() => onPlay(song)}
            tabIndex={0} aria-label={`Play ${displayTitle}`}
            onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onPlay(song); } }}
            className="luma-song-row group" data-current={isCurrent || undefined} data-menu-open={menuOpen || undefined}
        >
            <div className="luma-song-art">
                <AlbumArt song={song} className="w-full h-full" />
                {!isCurrent && <div className="luma-song-play"><IconPlaySolid size={18} fill="white" /></div>}
            </div>

            <div className="luma-song-main">
                <div className="luma-song-title">{displayTitle}</div>
                <div className="luma-song-sub">
                    <span>{song.artist || "Unknown Artist"}</span>
                    <span className="luma-song-sub-album"> · {song.album || "Unknown Album"}</span>
                </div>
            </div>
            <div className="luma-song-album">{song.album || "Unknown Album"}</div>
            <div className="luma-song-time">
                {isCurrent && (
                    <span className={`luma-eq ${isPlaying ? '' : 'luma-eq--paused'}`} role="img" aria-label={isPlaying ? 'Playing' : 'Paused'}>
                        <span /><span /><span /><span />
                    </span>
                )}
                {Math.floor(song.duration_seconds / 60)}:{String(Math.floor(song.duration_seconds) % 60).padStart(2, '0')}
            </div>

            {/* Actions Menu */}
            <div className="luma-song-menu">
                <GlassButton
                    variant="ghost" shape="circle"
                    aria-label={`Actions for ${song.title || 'track'}`} title="Track actions"
                    aria-expanded={menuOpen}
                    onClick={(e) => {
                        e.stopPropagation();
                        onMenuToggle(song);
                    }}
                    className="luma-song-menu-button"
                >
                    <IconMoreVertical size={18} />
                </GlassButton>

                {menuOpen && (
                    <GlassCard
                        onClick={(e) => e.stopPropagation()}
                        className="luma-track-menu luma-menu absolute right-0 top-full mt-1 w-56 z-[100] overflow-visible"
                    >
                        <GlassButton variant="ghost" className="luma-menu-item" disabled={song.missing} onClick={() => onQueue(song, true)}><IconNextTrack size={16} />Play next</GlassButton>
                        <GlassButton variant="ghost" className="luma-menu-item" disabled={song.missing} onClick={() => onQueue(song, false)}><IconQueue size={16} />Add to queue</GlassButton>
                        <GlassButton variant="ghost" className="luma-menu-item"
                            onClick={(e) => {
                                e.stopPropagation();
                                onShowInfo(song);
                                onMenuToggle(song);
                            }}
                        >
                            <IconInfo size={16} />Song info
                        </GlassButton>
                        <div className="luma-menu-separator" role="separator" />

                        <div className="relative">
                            <GlassButton variant="ghost"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setShowSubmenu(!showSubmenu);
                                }}
                                aria-expanded={showSubmenu}
                                className="luma-menu-item" data-active={showSubmenu || undefined}
                            >
                                <IconPlus size={16} />
                                <span className="flex-1">Add to playlist</span>
                                <IconChevronLeft size={14} />
                            </GlassButton>

                            {showSubmenu && (
                                <GlassCard
                                    onClick={(e) => e.stopPropagation()}
                                    className="luma-track-menu luma-menu absolute right-full top-0 mr-2 w-52 z-[101] overflow-hidden"
                                >
                                    <div className="luma-menu-label">Playlists</div>
                                    <div className="max-h-48 overflow-y-auto luma-scroll">
                                        {playlists.length === 0 ? (
                                            <div className="px-3 py-3 text-sm luma-text-3 text-center">No playlists yet</div>
                                        ) : (
                                            playlists.map((pl, i) => {
                                                const isAdded = pl.tracks.includes(song.path);
                                                return (
                                                    <div key={i} className="px-3 py-1">
                                                        <GlassCheckbox label={pl.name} aria-label={pl.name} checked={isAdded}
                                                            onChange={() => onAddToPlaylist(song, pl.name, true)} />
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </GlassCard>
                            )}
                        </div>
                    </GlassCard>
                )}
            </div>
        </div>
    );
});
