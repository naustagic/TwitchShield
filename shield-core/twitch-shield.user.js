// ==UserScript==
// @name         TwitchShield Core
// @namespace    https://github.com/naustagic/TwitchShield
// @version      38.0.0-shield
// @description  Block Twitch SSAI ads cleanly with Source-quality codec matching, pre-warmed fallback, and zero-pause HLS stripping
// @updateURL    https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js
// @downloadURL  https://raw.githubusercontent.com/naustagic/TwitchShield/master/shield-core/twitch-shield.user.js
// @author       naustagic (based on pixeltris/TwitchAdSolutions & cleanlock)
// @match        *://*.twitch.tv/*
// @run-at       document-start
// @inject-into  page
// @grant        none
// ==/UserScript==
(function() {
    'use strict';
    const ourTwitchAdSolutionsVersion = 26;// Used to prevent conflicts with outdated versions of the scripts
    if (typeof window.twitchAdSolutionsVersion !== 'undefined' && window.twitchAdSolutionsVersion >= ourTwitchAdSolutionsVersion) {
        console.log("skipping TwitchShield Core as there's another script active. ourVersion:" + ourTwitchAdSolutionsVersion + " activeVersion:" + window.twitchAdSolutionsVersion);
        window.twitchAdSolutionsVersion = ourTwitchAdSolutionsVersion;
        return;
    }
    window.twitchAdSolutionsVersion = ourTwitchAdSolutionsVersion;
    function declareOptions(scope) {
        scope.AdSignifier = 'stitched';
        scope.ClientID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
        scope.BackupPlayerTypes = [
            'embed',//Source
            'popout',//Source
            'autoplay',//360p
            //'picture-by-picture-CACHED'//360p (-CACHED is an internal suffix and is removed)
        ];
        scope.FallbackPlayerType = 'embed';
        scope.ForceAccessTokenPlayerType = 'popout';
        scope.SkipPlayerReloadOnHevc = false;// If true this will skip player reload on streams which have 2k/4k quality (if you enable this and you use the 2k/4k quality setting you'll get error #4000 / #3000 / spinning wheel on chrome based browsers)
        scope.AlwaysReloadPlayerOnAd = false;// Always pause/play when entering/leaving ads
        scope.ReloadPlayerAfterAd = false;// Zero-pause exit by default; reloads only when codec/resolution changed or ModifiedM3U8 was used
        scope.PlayerReloadMinimalRequestsTime = 1500;
        scope.PlayerReloadMinimalRequestsPlayerIndex = 0;//embed (Source) instead of autoplay (360p)
        scope.HasTriggeredPlayerReload = false;
        scope.StreamInfos = Object.create(null);
        scope.StreamInfosByUrl = Object.create(null);
        scope.GQLDeviceID = null;
        scope.ClientVersion = null;
        scope.ClientSession = null;
        scope.ClientIntegrityHeader = null;
        scope.AuthorizationHeader = undefined;
        scope.SimulatedAdsDepth = 0;
        scope.PlayerBufferingFix = true;// If true this will recover the player when it gets stuck buffering
        scope.PlayerBufferingDelay = 600;// How often should we check the player state (in milliseconds)
        scope.PlayerBufferingSameStateCount = 3;// How many times of seeing the same stalled state until we trigger recovery
        scope.PlayerBufferingDangerZone = 1;// The buffering time left (in seconds) when we should monitor closely
        scope.PlayerBufferingDoPlayerReload = false;// If true this will do a player reload instead of tiered soft recovery
        scope.PlayerBufferingMinRepeatDelay = 8000;// Minimum delay (in milliseconds) between each recovery attempt
        scope.PlayerBufferingPrerollCheckEnabled = false;// Enable this if you're getting an immediate recovery as you open a stream
        scope.PlayerBufferingPrerollCheckOffset = 5;// How far the stream needs to move before doing buffering mitigation
        scope.V2API = false;
        scope.IsAdStrippingEnabled = true;
        scope.AdSegmentCache = new Map();
        scope.AllSegmentsAreAdSegments = false;
    }
    let isActivelyStrippingAds = false;
    let lastStrippingBannerTime = 0;
    let localStorageHookFailed = false;
    const realHiddenGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')?.get;
    const realWebkitHiddenGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'webkitHidden')?.get;
    function isTabActuallyHidden() {
        try {
            if (realHiddenGetter && realHiddenGetter.call(document) === true) {
                return true;
            }
            if (realWebkitHiddenGetter && realWebkitHiddenGetter.call(document) === true) {
                return true;
            }
        } catch {}
        return false;
    }
    const twitchWorkers = [];
    const workerStringConflicts = [
        'twitch',
        'isVariantA'// TwitchNoSub
    ];
    const workerStringAllow = [];
    const workerStringReinsert = [
        'isVariantA',// TwitchNoSub (prior to (0.9))
        'besuper/',// TwitchNoSub (0.9)
        '${patch_url}'// TwitchNoSub (0.9.1)
    ];
    function getCleanWorker(worker) {
        let root = null;
        let parent = null;
        let proto = worker;
        while (proto) {
            const workerString = proto.toString();
            if (workerStringConflicts.some((x) => workerString.includes(x)) && !workerStringAllow.some((x) => workerString.includes(x))) {
                if (parent !== null) {
                    Object.setPrototypeOf(parent, Object.getPrototypeOf(proto));
                }
            } else {
                if (root === null) {
                    root = proto;
                }
                parent = proto;
            }
            proto = Object.getPrototypeOf(proto);
        }
        return root;
    }
    function getWorkersForReinsert(worker) {
        const result = [];
        let proto = worker;
        while (proto) {
            const workerString = proto.toString();
            if (workerStringReinsert.some((x) => workerString.includes(x))) {
                result.push(proto);
            }
            proto = Object.getPrototypeOf(proto);
        }
        return result;
    }
    function reinsertWorkers(worker, reinsert) {
        let parent = worker;
        for (let i = 0; i < reinsert.length; i++) {
            Object.setPrototypeOf(reinsert[i], parent);
            parent = reinsert[i];
        }
        return parent;
    }
    function isValidWorker(worker) {
        const workerString = worker.toString();
        return !workerStringConflicts.some((x) => workerString.includes(x))
            || workerStringAllow.some((x) => workerString.includes(x))
            || workerStringReinsert.some((x) => workerString.includes(x));
    }
    function hookWindowWorker() {
        const reinsert = getWorkersForReinsert(window.Worker);
        const newWorker = class Worker extends getCleanWorker(window.Worker) {
            constructor(twitchBlobUrl, options) {
                let isTwitchWorker = false;
                try {
                    isTwitchWorker = new URL(twitchBlobUrl).origin.endsWith('.twitch.tv');
                } catch {}
                if (!isTwitchWorker) {
                    super(twitchBlobUrl, options);
                    return;
                }
                const newBlobStr = `
                    const pendingFetchRequests = new Map();
                    ${stripAdSegments.toString()}
                    ${getVideoCodecFamily.toString()}
                    ${isBetterVariant.toString()}
                    ${getStreamVariantForResolution.toString()}
                    ${getStreamUrlForResolution.toString()}
                    ${fetchWithTimeout.toString()}
                    ${fetchBackupEncodings.toString()}
                    ${raceForClean.toString()}
                    ${processM3U8.toString()}
                    ${hookWorkerFetch.toString()}
                    ${declareOptions.toString()}
                    ${getAccessToken.toString()}
                    ${gqlRequest.toString()}
                    ${parseAttributes.toString()}
                    ${getWasmWorkerJs.toString()}
                    ${getServerTimeFromM3u8.toString()}
                    ${pruneStreamInfosByUrl.toString()}
                    ${replaceServerTimeInM3u8.toString()}
                    const workerString = getWasmWorkerJs(${JSON.stringify(String(twitchBlobUrl))});
                    declareOptions(self);
                    GQLDeviceID = ${GQLDeviceID ? JSON.stringify(GQLDeviceID) : 'null'};
                    AuthorizationHeader = ${AuthorizationHeader ? JSON.stringify(AuthorizationHeader) : 'undefined'};
                    ClientIntegrityHeader = ${ClientIntegrityHeader ? JSON.stringify(ClientIntegrityHeader) : 'null'};
                    ClientVersion = ${ClientVersion ? JSON.stringify(ClientVersion) : 'null'};
                    ClientSession = ${ClientSession ? JSON.stringify(ClientSession) : 'null'};
                    self.addEventListener('message', function(e) {
                        if (e.data.key == 'UpdateClientVersion') {
                            ClientVersion = e.data.value;
                        } else if (e.data.key == 'UpdateClientSession') {
                            ClientSession = e.data.value;
                        } else if (e.data.key == 'UpdateClientId') {
                            ClientID = e.data.value;
                        } else if (e.data.key == 'UpdateDeviceId') {
                            GQLDeviceID = e.data.value;
                        } else if (e.data.key == 'UpdateClientIntegrityHeader') {
                            ClientIntegrityHeader = e.data.value;
                        } else if (e.data.key == 'UpdateAuthorizationHeader') {
                            AuthorizationHeader = e.data.value;
                        } else if (e.data.key == 'FetchResponse') {
                            const responseData = e.data.value;
                            if (pendingFetchRequests.has(responseData.id)) {
                                const { resolve, reject } = pendingFetchRequests.get(responseData.id);
                                pendingFetchRequests.delete(responseData.id);
                                if (responseData.error) {
                                    reject(new Error(responseData.error));
                                } else {
                                    const response = new Response(responseData.body, {
                                        status: responseData.status,
                                        statusText: responseData.statusText,
                                        headers: responseData.headers
                                    });
                                    resolve(response);
                                }
                            }
                        } else if (e.data.key == 'TriggeredPlayerReload') {
                            HasTriggeredPlayerReload = true;
                        } else if (e.data.key == 'SimulateAds') {
                            SimulatedAdsDepth = e.data.value;
                            console.log('SimulatedAdsDepth: ' + SimulatedAdsDepth);
                        } else if (e.data.key == 'AllSegmentsAreAdSegments') {
                            AllSegmentsAreAdSegments = !AllSegmentsAreAdSegments;
                            console.log('AllSegmentsAreAdSegments: ' + AllSegmentsAreAdSegments);
                        }
                    });
                    hookWorkerFetch();
                    eval(workerString);
                `;
                const blobUrl = URL.createObjectURL(new Blob([newBlobStr], { type: 'text/javascript' }));
                super(blobUrl, options);
                setTimeout(() => {
                    try { URL.revokeObjectURL(blobUrl); } catch {}
                }, 10000);
                twitchWorkers.push(this);
                this.addEventListener('message', (e) => {
                    if (e.data.key == 'UpdateAdBlockBanner') {
                        updateAdblockBanner(e.data);
                    } else if (e.data.key == 'PauseResumePlayer') {
                        doTwitchPlayerTask(true, false);
                    } else if (e.data.key == 'ReloadPlayer') {
                        doTwitchPlayerTask(false, true);
                    }
                });
                this.addEventListener('message', async event => {
                    if (event.data.key == 'FetchRequest') {
                        const fetchRequest = event.data.value;
                        const responseData = await handleWorkerFetchRequest(fetchRequest);
                        this.postMessage({
                            key: 'FetchResponse',
                            value: responseData
                        });
                    }
                });
            }
            terminate() {
                const idx = twitchWorkers.indexOf(this);
                if (idx !== -1) {
                    twitchWorkers.splice(idx, 1);
                }
                return super.terminate();
            }
        };
        let workerInstance = reinsertWorkers(newWorker, reinsert);
        Object.defineProperty(window, 'Worker', {
            get: function() {
                return workerInstance;
            },
            set: function(value) {
                if (isValidWorker(value)) {
                    workerInstance = value;
                } else {
                    console.log('Attempt to set twitch worker denied');
                }
            }
        });
    }
    function getWasmWorkerJs(twitchBlobUrl) {
        const req = new XMLHttpRequest();
        req.open('GET', twitchBlobUrl, false);
        req.overrideMimeType("text/javascript");
        req.send();
        return req.responseText;
    }
    function fetchWithTimeout(realFetch, url, options, timeoutMs = 4000) {
        if (typeof AbortController === 'undefined') {
            return realFetch(url, options);
        }
        const controller = new AbortController();
        const timerId = setTimeout(() => controller.abort(), timeoutMs);
        const fetchOptions = Object.assign({}, options || {}, { signal: controller.signal });
        return realFetch(url, fetchOptions).finally(() => clearTimeout(timerId));
    }
    async function fetchBackupEncodings(streamInfo, playerType, realFetch) {
        const realPlayerType = playerType.replace('-CACHED', '');
        if (streamInfo.BackupFetchInFlight[playerType]) {
            return streamInfo.BackupFetchInFlight[playerType];
        }
        const promise = (async () => {
            try {
                const accessTokenResponse = await getAccessToken(streamInfo.ChannelName, realPlayerType);
                if (accessTokenResponse.status === 200) {
                    const accessToken = await accessTokenResponse.json();
                    const sig = accessToken?.data?.streamPlaybackAccessToken?.signature;
                    const tokenVal = accessToken?.data?.streamPlaybackAccessToken?.value;
                    if (sig && tokenVal) {
                        const urlInfo = new URL('https://usher.ttvnw.net/api/' + (V2API ? 'v2/' : '') + 'channel/hls/' + streamInfo.ChannelName + '.m3u8' + streamInfo.UsherParams);
                        urlInfo.searchParams.set('sig', sig);
                        urlInfo.searchParams.set('token', tokenVal);
                        const encodingsM3u8Response = await fetchWithTimeout(realFetch, urlInfo.href, undefined, 4000);
                        if (encodingsM3u8Response.status === 200) {
                            const m3u8 = await encodingsM3u8Response.text();
                            if (m3u8) {
                                const entry = {
                                    m3u8: m3u8,
                                    fetchedAt: Date.now(),
                                    cooldownUntil: 0
                                };
                                streamInfo.BackupEncodingsM3U8Cache[playerType] = entry;
                                return entry;
                            }
                        }
                    }
                }
            } catch (err) {}
            return null;
        })().finally(() => {
            delete streamInfo.BackupFetchInFlight[playerType];
        });
        streamInfo.BackupFetchInFlight[playerType] = promise;
        return promise;
    }
    function raceForClean(promises) {
        return new Promise((resolve) => {
            const results = new Array(promises.length);
            let settled = 0;
            let resolvedClean = false;
            if (promises.length === 0) {
                resolve({ clean: null, results: [] });
                return;
            }
            promises.forEach((p, idx) => {
                Promise.resolve(p).then((res) => {
                    results[idx] = res;
                    if (!resolvedClean && res && res.isClean && res.m3u8Text) {
                        resolvedClean = true;
                        resolve({ clean: res, results });
                    }
                }).catch(() => {
                    results[idx] = null;
                }).finally(() => {
                    settled++;
                    if (!resolvedClean && settled === promises.length) {
                        resolve({ clean: null, results });
                    }
                });
            });
        });
    }
    function hookWorkerFetch() {
        console.log('hookWorkerFetch (TwitchShield)');
        const realFetch = fetch;
        const blankMp4Base64 = 'AAAAKGZ0eXBtcDQyAAAAAWlzb21tcDQyZGFzaGF2YzFpc282aGxzZgAABEltb292AAAAbG12aGQAAAAAAAAAAAAAAAAAAYagAAAAAAABAAABAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAABqHRyYWsAAABcdGtoZAAAAAMAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAURtZGlhAAAAIG1kaGQAAAAAAAAAAAAAAAAAALuAAAAAAFXEAAAAAAAtaGRscgAAAAAAAAAAc291bgAAAAAAAAAAAAAAAFNvdW5kSGFuZGxlcgAAAADvbWluZgAAABBzbWhkAAAAAAAAAAAAAAAkZGluZgAAABxkcmVmAAAAAAAAAAEAAAAMdXJsIAAAAAEAAACzc3RibAAAAGdzdHNkAAAAAAAAAAEAAABXbXA0YQAAAAAAAAABAAAAAAAAAAAAAgAQAAAAALuAAAAAAAAzZXNkcwAAAAADgICAIgABAASAgIAUQBUAAAAAAAAAAAAAAAWAgIACEZAGgICAAQIAAAAQc3R0cwAAAAAAAAAAAAAAEHN0c2MAAAAAAAAAAAAAABRzdHN6AAAAAAAAAAAAAAAAAAAAEHN0Y28AAAAAAAAAAAAAAeV0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAoAAAAFoAAAAAAGBbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAA9CQAAAAABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABLG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAOxzdGJsAAAAoHN0c2QAAAAAAAAAAQAAAJBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAoABaABIAAAASAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGP//AAAAOmF2Y0MBTUAe/+EAI2dNQB6WUoFAX/LgLUBAQFAAAD6AAA6mDgAAHoQAA9CW7y4KAQAEaOuPIAAAABBzdHRzAAAAAAAAAAAAAAAQc3RzYwAAAAAAAAAAAAAAFHN0c3oAAAAAAAAAAAAAAAAAAAAQc3RjbwAAAAAAAAAAAAAASG12ZXgAAAAgdHJleAAAAAAAAAABAAAAAQAAAC4AAAAAAoAAAAAAACB0cmV4AAAAAAAAAAIAAAABAACCNQAAAAACQAAA';
        const blankMp4Raw = atob(blankMp4Base64);
        const blankMp4Bytes = new Uint8Array(blankMp4Raw.length);
        for (let i = 0; i < blankMp4Raw.length; i++) {
            blankMp4Bytes[i] = blankMp4Raw.charCodeAt(i);
        }
        const blankTsBytes = new Uint8Array(188);
        blankTsBytes[0] = 0x47;
        blankTsBytes[1] = 0x1F;
        blankTsBytes[2] = 0xFF;
        blankTsBytes[3] = 0x10;
        fetch = async function(url, options) {
            if (typeof url === 'string') {
                url = url.trimEnd();
                const cleanUrl = url.split('?')[0];
                if (AdSegmentCache.has(url)) {
                    if (cleanUrl.endsWith('.ts')) {
                        return new Response(blankTsBytes, {
                            status: 200,
                            statusText: 'OK',
                            headers: { 'Content-Type': 'video/mp2t' }
                        });
                    }
                    return new Response(blankMp4Bytes, {
                        status: 200,
                        statusText: 'OK',
                        headers: { 'Content-Type': 'video/mp4' }
                    });
                }
                if (cleanUrl.endsWith('.m3u8') || url.endsWith('m3u8')) {
                    return new Promise(function(resolve, reject) {
                        const processAfter = async function(response) {
                            if (response.status !== 200) {
                                resolve(response);
                                return;
                            }
                            const original = response.clone();
                            try {
                                resolve(new Response(await processM3U8(url, await response.text(), realFetch)));
                            } catch (err) {
                                console.error('processM3U8 failed, passing original playlist through', err);
                                resolve(original);
                            }
                        };
                        const send = function() {
                            return realFetch(url, options).then(function(response) {
                                processAfter(response);
                            })['catch'](function(err) {
                                reject(err);
                            });
                        };
                        send();
                    });
                } else if (url.includes('/channel/hls/') && !url.includes('picture-by-picture')) {
                    V2API = url.includes('/api/v2/');
                    const channelMatch = (new URL(url)).pathname.match(/([^\/]+)(?=\.\w+$)/);
                    if (!channelMatch) {
                        return realFetch.apply(this, arguments);
                    }
                    const channelName = channelMatch[0];
                    if (ForceAccessTokenPlayerType) {
                        // parent_domains is used to determine if the player is embeded and stripping it gets rid of fake ads
                        const tempUrl = new URL(url);
                        tempUrl.searchParams.delete('parent_domains');
                        url = tempUrl.toString();
                    }
                    return new Promise(function(resolve, reject) {
                        const processAfter = async function(response) {
                            if (response.status != 200) {
                                resolve(response);
                                return;
                            }
                            const original = response.clone();
                            try {
                                await processEncodings(response);
                            } catch (err) {
                                console.error('master playlist processing failed, passing original through', err);
                                resolve(original);
                            }
                        };
                        const processEncodings = async function(response) {
                            if (response.status == 200) {
                                const encodingsM3u8 = await response.text();
                                const serverTime = getServerTimeFromM3u8(encodingsM3u8);
                                let streamInfo = StreamInfos[channelName];
                                if (streamInfo != null && streamInfo.EncodingsM3U8 != null) {
                                    const cachedUrl = streamInfo.EncodingsM3U8.match(/^https:.*\.m3u8$/m)?.[0];
                                    let isAlive = false;
                                    if (cachedUrl) {
                                        try { isAlive = (await fetchWithTimeout(realFetch, cachedUrl, undefined, 4000)).status === 200; } catch {}
                                    }
                                    if (!isAlive) {
                                        // The cached encodings are dead (the stream probably restarted)
                                        streamInfo = null;
                                    }
                                }
                                if (streamInfo == null || streamInfo.EncodingsM3U8 == null) {
                                    pruneStreamInfosByUrl(channelName);
                                    StreamInfos[channelName] = streamInfo = {
                                        ChannelName: channelName,
                                        IsShowingAd: false,
                                        LastPlayerReload: 0,
                                        EncodingsM3U8: encodingsM3u8,
                                        ModifiedM3U8: null,
                                        IsUsingModifiedM3U8: false,
                                        UsherParams: (new URL(url)).search,
                                        RequestedAds: new Set(),
                                        Urls: Object.create(null),
                                        ResolutionList: [],
                                        BackupEncodingsM3U8Cache: Object.create(null),
                                        BackupFetchInFlight: Object.create(null),
                                        ActiveBackupPlayerType: null,
                                        IsMidroll: false,
                                        IsStrippingAdSegments: false,
                                        NumStrippedAdSegments: 0,
                                        HadStrippedSegments: false,
                                        HadQualityOrCodecMismatch: false
                                    };
                                    const lines = encodingsM3u8.replaceAll('\r', '').split('\n');
                                    for (let i = 0; i < lines.length - 1; i++) {
                                        if (lines[i].startsWith('#EXT-X-STREAM-INF') && lines[i + 1].includes('.m3u8')) {
                                            const colonIdx = lines[i].indexOf(':');
                                            const attributes = parseAttributes(colonIdx !== -1 ? lines[i].substring(colonIdx + 1) : lines[i]);
                                            const resolution = attributes['RESOLUTION'];
                                            if (resolution) {
                                                const resolutionInfo = {
                                                    Resolution: resolution,
                                                    FrameRate: attributes['FRAME-RATE'],
                                                    Codecs: attributes['CODECS'],
                                                    Url: lines[i + 1]
                                                };
                                                streamInfo.Urls[lines[i + 1]] = resolutionInfo;
                                                streamInfo.ResolutionList.push(resolutionInfo);
                                            }
                                            StreamInfosByUrl[lines[i + 1]] = streamInfo;
                                        }
                                    }
                                    const nonHevcResolutionList = streamInfo.ResolutionList.filter((element) => element.Codecs?.startsWith('avc') || element.Codecs?.startsWith('av0'));
                                    if (AlwaysReloadPlayerOnAd || (nonHevcResolutionList.length > 0 && streamInfo.ResolutionList.some((element) => element.Codecs?.startsWith('hev') || element.Codecs?.startsWith('hvc')) && !SkipPlayerReloadOnHevc)) {
                                        if (nonHevcResolutionList.length > 0) {
                                            for (let i = 0; i < lines.length - 1; i++) {
                                                if (lines[i].startsWith('#EXT-X-STREAM-INF')) {
                                                    const resSettings = parseAttributes(lines[i].substring(lines[i].indexOf(':') + 1));
                                                    const codecsKey = 'CODECS';
                                                    if (resSettings[codecsKey]?.startsWith('hev') || resSettings[codecsKey]?.startsWith('hvc')) {
                                                        const oldResolution = resSettings['RESOLUTION'];
                                                        const [targetWidth, targetHeight] = oldResolution.split('x').map(Number);
                                                        const targetFps = Number(resSettings['FRAME-RATE']) || 0;
                                                        const newResolutionInfo = [...nonHevcResolutionList].sort((a, b) => {
                                                            const [streamWidthA, streamHeightA] = a.Resolution.split('x').map(Number);
                                                            const [streamWidthB, streamHeightB] = b.Resolution.split('x').map(Number);
                                                            const areaDiff = Math.abs((streamWidthA * streamHeightA) - (targetWidth * targetHeight)) - Math.abs((streamWidthB * streamHeightB) - (targetWidth * targetHeight));
                                                            if (areaDiff !== 0) {
                                                                return areaDiff;
                                                            }
                                                            const fpsDiffA = targetFps > 0 && a.FrameRate ? Math.abs(Number(a.FrameRate) - targetFps) : 0;
                                                            const fpsDiffB = targetFps > 0 && b.FrameRate ? Math.abs(Number(b.FrameRate) - targetFps) : 0;
                                                            return fpsDiffA - fpsDiffB;
                                                        })[0];
                                                        console.log('ModifiedM3U8 swap ' + resSettings[codecsKey] + ' to ' + newResolutionInfo.Codecs + ' oldRes:' + oldResolution + ' newRes:' + newResolutionInfo.Resolution);
                                                        lines[i] = lines[i].replace(/CODECS="[^"]+"/, `CODECS="${newResolutionInfo.Codecs}"`);
                                                        lines[i + 1] = newResolutionInfo.Url + ' '.repeat(i + 1);// The stream doesn't load unless each url line is unique
                                                    }
                                                }
                                            }
                                        }
                                        if (nonHevcResolutionList.length > 0 || AlwaysReloadPlayerOnAd) {
                                            streamInfo.ModifiedM3U8 = lines.join('\n');
                                        }
                                    }
                                    // Pre-warm embed master playlist asynchronously so the first ad triggers near-instant swap
                                    setTimeout(() => {
                                        if (StreamInfos[channelName] === streamInfo && !streamInfo.BackupEncodingsM3U8Cache['embed']) {
                                            fetchBackupEncodings(streamInfo, 'embed', realFetch).catch(() => {});
                                        }
                                    }, 750);
                                }
                                streamInfo.LastPlayerReload = Date.now();
                                resolve(new Response(replaceServerTimeInM3u8(streamInfo.IsUsingModifiedM3U8 ? streamInfo.ModifiedM3U8 : streamInfo.EncodingsM3U8, serverTime)));
                            } else {
                                resolve(response);
                            }
                        };
                        const send = function() {
                            return realFetch(url, options).then(function(response) {
                                processAfter(response);
                            })['catch'](function(err) {
                                reject(err);
                            });
                        };
                        send();
                    });
                }
            }
            return realFetch.apply(this, arguments);
        };
    }
    function pruneStreamInfosByUrl(channelName) {
        for (const key in StreamInfosByUrl) {
            if (StreamInfosByUrl[key] && StreamInfosByUrl[key].ChannelName === channelName) {
                delete StreamInfosByUrl[key];
            }
        }
    }
    function getServerTimeFromM3u8(encodingsM3u8) {
        if (V2API) {
            const matches = encodingsM3u8.match(/#EXT-X-SESSION-DATA:DATA-ID="SERVER-TIME",VALUE="([^"]+)"/);
            return matches && matches.length > 1 ? matches[1] : null;
        }
        const matches = encodingsM3u8.match('SERVER-TIME="([0-9.]+)"');
        return matches && matches.length > 1 ? matches[1] : null;
    }
    function replaceServerTimeInM3u8(encodingsM3u8, newServerTime) {
        if (V2API) {
            return newServerTime ? encodingsM3u8.replace(/(#EXT-X-SESSION-DATA:DATA-ID="SERVER-TIME",VALUE=")[^"]+(")/, `$1${newServerTime}$2`) : encodingsM3u8;
        }
        return newServerTime ? encodingsM3u8.replace(new RegExp('(SERVER-TIME=")[0-9.]+"'), `SERVER-TIME="${newServerTime}"`) : encodingsM3u8;
    }
    function stripAdSegments(textStr, stripAllSegments, streamInfo) {
        let hasStrippedAdSegments = false;
        const lines = textStr.replaceAll('\r', '').split('\n');
        const newAdUrl = 'https://twitch.tv';
        for (let i = 0; i < lines.length; i++) {
            let line = lines[i];
            // Remove tracking urls and ad verification payloads which appear in the overlay UI or trigger ad beacons
            line = line
                .replaceAll(/(X-TV-TWITCH-AD-URL=")(?:[^"]*)(")/g, `$1${newAdUrl}$2`)
                .replaceAll(/(X-TV-TWITCH-AD-CLICK-TRACKING-URL=")(?:[^"]*)(")/g, `$1${newAdUrl}$2`)
                .replaceAll(/(X-TV-TWITCH-AD-TRACKING-START=")(?:[^"]*)(")/g, `$1${newAdUrl}$2`)
                .replaceAll(/(X-TV-TWITCH-TRIGGER-URL=")(?:[^"]*)(")/g, `$1${newAdUrl}$2`)
                .replaceAll(/(X-TV-TWITCH-AD-ADVERIFICATIONS=")(?:[^"]*)(")/g, `$1[]$2`);
            lines[i] = line;
            if (i < lines.length - 1 && line.startsWith('#EXTINF') && (!line.includes(',live') || stripAllSegments || AllSegmentsAreAdSegments)) {
                const segmentUrl = lines[i + 1];
                if (!AdSegmentCache.has(segmentUrl)) {
                    streamInfo.NumStrippedAdSegments++;
                }
                AdSegmentCache.set(segmentUrl, Date.now());
                hasStrippedAdSegments = true;
            }
            if (line.includes(AdSignifier)) {
                hasStrippedAdSegments = true;
            }
        }
        if (hasStrippedAdSegments) {
            streamInfo.HadStrippedSegments = true;
            for (let i = 0; i < lines.length; i++) {
                // No low latency during ads (otherwise it's possible for the player to prefetch and display ad segments)
                if (lines[i].startsWith('#EXT-X-TWITCH-PREFETCH:')) {
                    lines[i] = '';
                }
            }
        } else {
            streamInfo.NumStrippedAdSegments = 0;
        }
        streamInfo.IsStrippingAdSegments = hasStrippedAdSegments;
        AdSegmentCache.forEach((value, key, map) => {
            if (value < Date.now() - 120000) {
                map.delete(key);
            }
        });
        return lines.join('\n');
    }
    function getVideoCodecFamily(codecs) {
        if (!codecs || typeof codecs !== 'string') {
            return '';
        }
        const parts = codecs.split(',').map((c) => c.trim().toLowerCase());
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            if (part.startsWith('avc1') || part.startsWith('avc3') || part.startsWith('avc')) {
                return 'h264';
            }
            if (part.startsWith('av01') || part.startsWith('av0')) {
                return 'av1';
            }
            if (part.startsWith('hev1') || part.startsWith('hvc1') || part.startsWith('hev') || part.startsWith('hvc')) {
                return 'hevc';
            }
        }
        return parts[0] || '';
    }
    function isBetterVariant(a, b) {
        if (a.codecMatched !== b.codecMatched) {
            return a.codecMatched;
        }
        if (a.areaDiff !== b.areaDiff) {
            return a.areaDiff < b.areaDiff;
        }
        if (a.fpsMatched !== b.fpsMatched) {
            return a.fpsMatched;
        }
        if (Math.abs(a.fpsDiff - b.fpsDiff) > 0.01) {
            return a.fpsDiff < b.fpsDiff;
        }
        return a.bandwidth > b.bandwidth;
    }
    function getStreamVariantForResolution(encodingsM3u8, resolutionInfo) {
        const encodingsLines = encodingsM3u8.replaceAll('\r', '').split('\n');
        const [targetWidth, targetHeight] = String(resolutionInfo.Resolution || '0x0').split('x').map(Number);
        const targetArea = (targetWidth || 0) * (targetHeight || 0);
        const targetFps = Number(resolutionInfo.FrameRate) || 0;
        const targetCodecFamily = getVideoCodecFamily(resolutionInfo.Codecs);
        let bestVariant = null;
        for (let i = 0; i < encodingsLines.length - 1; i++) {
            if (encodingsLines[i].startsWith('#EXT-X-STREAM-INF') && encodingsLines[i + 1].includes('.m3u8')) {
                const colonIdx = encodingsLines[i].indexOf(':');
                const attributes = parseAttributes(colonIdx !== -1 ? encodingsLines[i].substring(colonIdx + 1) : encodingsLines[i]);
                const resolution = attributes['RESOLUTION'];
                if (resolution) {
                    const [width, height] = String(resolution).split('x').map(Number);
                    const area = (width || 0) * (height || 0);
                    const areaDiff = Math.abs(area - targetArea);
                    const frameRate = Number(attributes['FRAME-RATE']) || 0;
                    const fpsDiff = targetFps > 0 && frameRate > 0 ? Math.abs(frameRate - targetFps) : 0;
                    const fpsMatched = targetFps > 0 && frameRate > 0 ? fpsDiff <= 1.5 : true;
                    const codecs = attributes['CODECS'] || '';
                    const codecFamily = getVideoCodecFamily(codecs);
                    const codecMatched = !targetCodecFamily || !codecFamily || codecFamily === targetCodecFamily;
                    const bandwidth = Number(attributes['BANDWIDTH']) || 0;
                    const candidate = {
                        url: encodingsLines[i + 1],
                        resolution,
                        width: width || 0,
                        height: height || 0,
                        area,
                        areaDiff,
                        frameRate,
                        fpsDiff,
                        fpsMatched,
                        codecs,
                        codecFamily,
                        codecMatched,
                        bandwidth
                    };
                    if (!bestVariant || isBetterVariant(candidate, bestVariant)) {
                        bestVariant = candidate;
                    }
                }
            }
        }
        return bestVariant;
    }
    function getStreamUrlForResolution(encodingsM3u8, resolutionInfo) {
        return getStreamVariantForResolution(encodingsM3u8, resolutionInfo)?.url || null;
    }
    async function processM3U8(url, textStr, realFetch) {
        const streamInfo = StreamInfosByUrl[url];
        if (!streamInfo) {
            return textStr;
        }
        if (HasTriggeredPlayerReload) {
            HasTriggeredPlayerReload = false;
            streamInfo.LastPlayerReload = Date.now();
        }
        const haveAdTags = textStr.includes(AdSignifier) || SimulatedAdsDepth > 0;
        if (haveAdTags) {
            streamInfo.IsMidroll = textStr.includes('"MIDROLL"') || textStr.includes('"midroll"');
            if (!streamInfo.IsShowingAd) {
                streamInfo.IsShowingAd = true;
                postMessage({
                    key: 'UpdateAdBlockBanner',
                    isMidroll: streamInfo.IsMidroll,
                    hasAds: streamInfo.IsShowingAd,
                    isStrippingAdSegments: false
                });
            }
            if (!streamInfo.IsMidroll) {
                const lines = textStr.replaceAll('\r', '').split('\n');
                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i];
                    if (line.startsWith('#EXTINF') && lines.length > i + 1) {
                        if (!line.includes(',live') && !streamInfo.RequestedAds.has(lines[i + 1])) {
                            if (streamInfo.RequestedAds.size >= 200) {
                                const oldestUrl = streamInfo.RequestedAds.values().next().value;
                                if (oldestUrl !== undefined) {
                                    streamInfo.RequestedAds.delete(oldestUrl);
                                }
                            }
                            streamInfo.RequestedAds.add(lines[i + 1]);
                            realFetch(lines[i + 1]).then((response) => response.blob()).catch(() => {});
                            break;
                        }
                    }
                }
            }
            const currentResolution = streamInfo.Urls[url];
            if (!currentResolution) {
                console.log('Ads will leak due to missing resolution info for ' + url);
                return textStr;
            }
            const isHevc = currentResolution.Codecs?.startsWith('hev') || currentResolution.Codecs?.startsWith('hvc');
            if (((isHevc && !SkipPlayerReloadOnHevc) || AlwaysReloadPlayerOnAd) && streamInfo.ModifiedM3U8 && !streamInfo.IsUsingModifiedM3U8) {
                streamInfo.IsUsingModifiedM3U8 = true;
                streamInfo.LastPlayerReload = Date.now();
                postMessage({
                    key: 'ReloadPlayer'
                });
            }
            let backupPlayerType = null;
            let backupM3u8 = null;
            let backupVariant = null;
            let fallbackM3u8 = null;
            let fallbackPlayerTypeUsed = null;
            let fallbackVariant = null;
            let startIndex = 0;
            let isDoingMinimalRequests = false;
            if (streamInfo.LastPlayerReload > Date.now() - PlayerReloadMinimalRequestsTime) {
                startIndex = PlayerReloadMinimalRequestsPlayerIndex;
                isDoingMinimalRequests = true;
            }
            async function tryPlayerType(playerType, playerTypeIndex) {
                const realPlayerType = playerType.replace('-CACHED', '');
                const isFullyCachedPlayerType = playerType != realPlayerType;
                let fallbackCandidate = null;
                for (let i = 0; i < 2; i++) {
                    let isFreshM3u8 = false;
                    let cacheEntry = streamInfo.BackupEncodingsM3U8Cache[playerType];
                    if (cacheEntry && (Date.now() - cacheEntry.fetchedAt > 600000)) {
                        streamInfo.BackupEncodingsM3U8Cache[playerType] = null;
                        cacheEntry = null;
                    }
                    if (!cacheEntry) {
                        isFreshM3u8 = true;
                        cacheEntry = await fetchBackupEncodings(streamInfo, playerType, realFetch);
                    }
                    if (cacheEntry && cacheEntry.m3u8) {
                        try {
                            const variant = getStreamVariantForResolution(cacheEntry.m3u8, currentResolution);
                            if (!variant || !variant.url) {
                                streamInfo.BackupEncodingsM3U8Cache[playerType] = null;
                                if (isFreshM3u8) {
                                    break;
                                }
                                continue;
                            }
                            const streamM3u8Response = await fetchWithTimeout(realFetch, variant.url, undefined, 4000);
                            if (streamM3u8Response.status !== 200) {
                                // HTTP invalidation: clear master playlist cache
                                streamInfo.BackupEncodingsM3U8Cache[playerType] = null;
                                if (isFreshM3u8) {
                                    break;
                                }
                                continue;
                            }
                            const m3u8Text = await streamM3u8Response.text();
                            if (m3u8Text) {
                                const isClean = !m3u8Text.includes(AdSignifier) && (SimulatedAdsDepth == 0 || playerTypeIndex >= SimulatedAdsDepth - 1);
                                fallbackCandidate = { playerType, m3u8Text, variant };
                                if (isClean) {
                                    cacheEntry.cooldownUntil = 0;
                                    return { playerType, m3u8Text, variant, fallbackCandidate, isClean: true };
                                }
                                if (isFullyCachedPlayerType || isDoingMinimalRequests) {
                                    if (isFreshM3u8) {
                                        cacheEntry.cooldownUntil = Date.now() + 15000;
                                    }
                                    break;
                                }
                                if (isFreshM3u8) {
                                    // Freshly fetched master still serves ads: retain cache and set ad-state cooldown
                                    cacheEntry.cooldownUntil = Date.now() + 15000;
                                    break;
                                }
                                if (cacheEntry.cooldownUntil > Date.now()) {
                                    // In ad-state cooldown: do not clear cache or re-hit Usher
                                    break;
                                }
                                // Stale cached master started serving ads: refresh once
                                streamInfo.BackupEncodingsM3U8Cache[playerType] = null;
                                continue;
                            }
                        } catch (err) {
                            streamInfo.BackupEncodingsM3U8Cache[playerType] = null;
                            if (isFreshM3u8) {
                                break;
                            }
                            continue;
                        }
                    } else {
                        break;
                    }
                }
                return { playerType: null, m3u8Text: null, variant: null, fallbackCandidate, isClean: false };
            }
            const recordFallback = (candidate) => {
                if (!candidate || !candidate.m3u8Text) {
                    return;
                }
                if (!fallbackM3u8 || candidate.playerType === FallbackPlayerType) {
                    fallbackM3u8 = candidate.m3u8Text;
                    fallbackPlayerTypeUsed = candidate.playerType;
                    fallbackVariant = candidate.variant;
                }
            };
            const triedPlayerTypes = new Set();
            // Sticky ActiveBackupPlayerType fast-path (~50ms on cached Source stream)
            const activePt = streamInfo.ActiveBackupPlayerType;
            if (activePt && (activePt.startsWith('embed') || activePt.startsWith('popout'))) {
                const activeCache = streamInfo.BackupEncodingsM3U8Cache[activePt];
                const activeIdx = BackupPlayerTypes.indexOf(activePt);
                if (activeCache && (Date.now() - activeCache.fetchedAt <= 600000) && activeIdx !== -1) {
                    triedPlayerTypes.add(activePt);
                    const fastRes = await tryPlayerType(activePt, activeIdx);
                    recordFallback(fastRes.fallbackCandidate);
                    if (fastRes.isClean && fastRes.m3u8Text) {
                        backupPlayerType = fastRes.playerType;
                        backupM3u8 = fastRes.m3u8Text;
                        backupVariant = fastRes.variant;
                    }
                }
            }
            const sourceBatch = [];
            const fallbackBatch = [];
            for (let playerTypeIndex = startIndex; playerTypeIndex < BackupPlayerTypes.length; playerTypeIndex++) {
                const pt = BackupPlayerTypes[playerTypeIndex];
                if (triedPlayerTypes.has(pt)) {
                    continue;
                }
                if (pt.startsWith('embed') || pt.startsWith('popout')) {
                    sourceBatch.push({ pt, playerTypeIndex });
                } else {
                    fallbackBatch.push({ pt, playerTypeIndex });
                }
            }
            // Race Source player types so the first clean Source playlist resolves immediately
            if (!backupM3u8 && sourceBatch.length > 0) {
                const { clean, results } = await raceForClean(sourceBatch.map((item) => tryPlayerType(item.pt, item.playerTypeIndex)));
                if (clean && clean.isClean && clean.m3u8Text) {
                    backupPlayerType = clean.playerType;
                    backupM3u8 = clean.m3u8Text;
                    backupVariant = clean.variant;
                } else {
                    for (const res of results) {
                        if (res && res.fallbackCandidate) {
                            recordFallback(res.fallbackCandidate);
                        }
                    }
                }
            }
            // Only fall back to lower-res player types if no clean Source playlist was found
            for (let idx = 0; !backupM3u8 && idx < fallbackBatch.length; idx++) {
                const res = await tryPlayerType(fallbackBatch[idx].pt, fallbackBatch[idx].playerTypeIndex);
                if (res.isClean && res.m3u8Text) {
                    backupPlayerType = res.playerType;
                    backupM3u8 = res.m3u8Text;
                    backupVariant = res.variant;
                } else if (res.fallbackCandidate && !fallbackM3u8) {
                    recordFallback(res.fallbackCandidate);
                }
            }
            // Dirty fallback only after both Source and fallback batches have been tried
            if (!backupM3u8 && fallbackM3u8) {
                backupPlayerType = fallbackPlayerTypeUsed || FallbackPlayerType;
                backupM3u8 = fallbackM3u8;
                backupVariant = fallbackVariant;
            }
            if (backupM3u8) {
                if (backupVariant && (!backupVariant.codecMatched || backupVariant.areaDiff > 0)) {
                    streamInfo.HadQualityOrCodecMismatch = true;
                }
                textStr = backupM3u8;
                if (streamInfo.ActiveBackupPlayerType != backupPlayerType) {
                    streamInfo.ActiveBackupPlayerType = backupPlayerType;
                    console.log(`Blocking${(streamInfo.IsMidroll ? ' midroll ' : ' ')}ads (${backupPlayerType})`);
                }
            }
            const stripHevc = isHevc && streamInfo.ModifiedM3U8;
            if (IsAdStrippingEnabled || stripHevc) {
                textStr = stripAdSegments(textStr, stripHevc, streamInfo);
            }
        } else if (streamInfo.IsShowingAd) {
            console.log('Finished blocking ads');
            const needsReload = streamInfo.IsUsingModifiedM3U8 || streamInfo.HadQualityOrCodecMismatch || ReloadPlayerAfterAd;
            const needsSoftRecover = !needsReload && streamInfo.HadStrippedSegments;
            streamInfo.IsShowingAd = false;
            streamInfo.IsStrippingAdSegments = false;
            streamInfo.NumStrippedAdSegments = 0;
            streamInfo.ActiveBackupPlayerType = null;
            streamInfo.HadStrippedSegments = false;
            streamInfo.HadQualityOrCodecMismatch = false;
            streamInfo.RequestedAds.clear();
            AdSegmentCache.clear();
            if (needsReload) {
                streamInfo.IsUsingModifiedM3U8 = false;
                streamInfo.LastPlayerReload = Date.now();
                postMessage({
                    key: 'ReloadPlayer'
                });
            } else if (needsSoftRecover) {
                postMessage({
                    key: 'PauseResumePlayer'
                });
            }
        }
        postMessage({
            key: 'UpdateAdBlockBanner',
            isMidroll: streamInfo.IsMidroll,
            hasAds: streamInfo.IsShowingAd,
            isStrippingAdSegments: streamInfo.IsStrippingAdSegments,
            numStrippedAdSegments: streamInfo.NumStrippedAdSegments
        });
        return textStr;
    }
    function parseAttributes(str) {
        return Object.fromEntries(
            str.split(/(?:^|,)((?:[^=]*)=(?:"[^"]*"|[^,]*))/)
            .filter(Boolean)
            .map(x => {
                const idx = x.indexOf('=');
                const key = x.substring(0, idx);
                const value = x.substring(idx + 1);
                const num = Number(value);
                return [key, Number.isNaN(num) ? value.startsWith('"') ? JSON.parse(value) : value : num];
            }));
    }
    function getAccessToken(channelName, playerType) {
        const body = {
            operationName: 'PlaybackAccessToken',
            variables: {
                isLive: true,
                login: channelName,
                isVod: false,
                vodID: "",
                playerType: playerType,
                platform: playerType == 'autoplay' ? 'android' : 'web'
            },
            extensions: {
                persistedQuery: {
                    version:1,
                    sha256Hash:"ed230aa1e33e07eebb8928504583da78a5173989fadfb1ac94be06a04f3cdbe9"
                }
            }
        };
        return gqlRequest(body, playerType);
    }
    function gqlRequest(body, playerType) {
        if (!GQLDeviceID) {
            GQLDeviceID = '';
            const dcharacters = 'abcdefghijklmnopqrstuvwxyz0123456789';
            const dcharactersLength = dcharacters.length;
            for (let i = 0; i < 32; i++) {
                GQLDeviceID += dcharacters.charAt(Math.floor(Math.random() * dcharactersLength));
            }
        }
        let headers = {
            'Client-ID': ClientID,
            'X-Device-Id': GQLDeviceID,
            'Authorization': AuthorizationHeader,
            ...(ClientIntegrityHeader && {'Client-Integrity': ClientIntegrityHeader}),
            ...(ClientVersion && {'Client-Version': ClientVersion}),
            ...(ClientSession && {'Client-Session-Id': ClientSession})
        };
        return new Promise((resolve, reject) => {
            const requestId = Math.random().toString(36).substring(2, 15);
            const timerId = setTimeout(() => {
                if (pendingFetchRequests.has(requestId)) {
                    pendingFetchRequests.delete(requestId);
                    reject(new Error('GQL request timed out'));
                }
            }, 5500);
            const fetchRequest = {
                id: requestId,
                url: 'https://gql.twitch.tv/gql',
                options: {
                    method: 'POST',
                    body: JSON.stringify(body),
                    headers
                }
            };
            pendingFetchRequests.set(requestId, {
                resolve: (value) => {
                    clearTimeout(timerId);
                    resolve(value);
                },
                reject: (err) => {
                    clearTimeout(timerId);
                    reject(err);
                }
            });
            postMessage({
                key: 'FetchRequest',
                value: fetchRequest
            });
        });
    }
    let playerForMonitoringBuffering = null;
    const playerBufferState = {
        channelName: null,
        hasStreamStarted: false,
        position: 0,
        bufferedPosition: 0,
        bufferDuration: 0,
        numSame: 0,
        lastFixTime: 0,
        consecutiveFixCount: 0,
        isLive: true
    };
    function monitorPlayerBuffering() {
        if (playerForMonitoringBuffering) {
            try {
                const player = playerForMonitoringBuffering.player;
                const state = playerForMonitoringBuffering.state;
                const strippingActive = isActivelyStrippingAds && (Date.now() - lastStrippingBannerTime < 6000);
                if (isActivelyStrippingAds && !strippingActive) {
                    isActivelyStrippingAds = false;
                }
                if (!player.core) {
                    playerForMonitoringBuffering = null;
                } else if (player.isPaused() || player.core?.paused || isTabActuallyHidden() || strippingActive) {
                    playerBufferState.numSame = 0;
                } else if (state.props?.content?.type === 'live' && !player.getHTMLVideoElement()?.ended && playerBufferState.lastFixTime <= Date.now() - PlayerBufferingMinRepeatDelay) {
                    const m3u8Url = player.core?.state?.path;
                    if (m3u8Url) {
                        const fileName = new URL(m3u8Url).pathname.split('/').pop();
                        if (fileName?.endsWith('.m3u8')) {
                            const channelName = fileName.slice(0, -5);
                            if (playerBufferState.channelName != channelName) {
                                playerBufferState.channelName = channelName;
                                playerBufferState.hasStreamStarted = false;
                                playerBufferState.numSame = 0;
                                playerBufferState.consecutiveFixCount = 0;
                            }
                        }
                    }
                    const video = player.getHTMLVideoElement?.();
                    if (video?.error) {
                        console.log('Video error detected, reloading Twitch player');
                        playerBufferState.consecutiveFixCount = 0;
                        doTwitchPlayerTask(false, true);
                    } else {
                        const playerStateStr = player.getState();
                        if (playerStateStr === 'Playing') {
                            playerBufferState.hasStreamStarted = true;
                        }
                        const position = player.core?.state?.position;
                        const bufferedPosition = player.core?.state?.bufferedPosition;
                        const bufferDuration = player.getBufferDuration();
                        if (position !== undefined && bufferedPosition !== undefined) {
                            const isProgressing = position > playerBufferState.position && playerStateStr === 'Playing';
                            const isStalled = !isProgressing && (
                                playerBufferState.position === position ||
                                playerStateStr === 'Buffering' ||
                                (video != null && video.readyState < 3)
                            );
                            if (playerBufferState.hasStreamStarted &&
                                (!PlayerBufferingPrerollCheckEnabled || position > PlayerBufferingPrerollCheckOffset) &&
                                isStalled &&
                                (position != 0 || bufferedPosition != 0 || bufferDuration != 0)
                            ) {
                                playerBufferState.numSame++;
                                if (playerBufferState.numSame >= PlayerBufferingSameStateCount) {
                                    const now = Date.now();
                                    if (now - playerBufferState.lastFixTime <= 20000) {
                                        playerBufferState.consecutiveFixCount++;
                                    } else {
                                        playerBufferState.consecutiveFixCount = 1;
                                    }
                                    playerBufferState.numSame = 0;
                                    if (PlayerBufferingDoPlayerReload || playerBufferState.consecutiveFixCount >= 3) {
                                        console.log('Escalating buffer recovery to player reload');
                                        playerBufferState.consecutiveFixCount = 0;
                                        doTwitchPlayerTask(false, true);
                                    } else {
                                        // Tier 1: soft gap-jump if a buffered range exists ahead of currentTime
                                        let didGapJump = false;
                                        if (video && video.buffered && video.buffered.length > 0) {
                                            const currentTime = video.currentTime;
                                            for (let r = 0; r < video.buffered.length; r++) {
                                                const rangeStart = video.buffered.start(r);
                                                const rangeEnd = video.buffered.end(r);
                                                if (rangeStart > currentTime + 0.05 && rangeEnd > rangeStart + 0.1) {
                                                    console.log('Soft gap-jump recovery from ' + currentTime.toFixed(2) + ' to ' + (rangeStart + 0.05).toFixed(2));
                                                    video.currentTime = rangeStart + 0.05;
                                                    const playPromise = video.play?.();
                                                    if (playPromise && typeof playPromise.catch === 'function') {
                                                        playPromise.catch(() => {});
                                                    }
                                                    playerBufferState.lastFixTime = Date.now();
                                                    didGapJump = true;
                                                    break;
                                                }
                                            }
                                        }
                                        if (!didGapJump) {
                                            // Tier 2: async pause/play recovery
                                            console.log('Attempt to fix buffering position:' + playerBufferState.position + ' bufferedPosition:' + playerBufferState.bufferedPosition + ' bufferDuration:' + playerBufferState.bufferDuration);
                                            doTwitchPlayerTask(true, false);
                                        }
                                    }
                                }
                            } else {
                                playerBufferState.numSame = 0;
                            }
                            playerBufferState.position = position;
                            playerBufferState.bufferedPosition = bufferedPosition;
                            playerBufferState.bufferDuration = bufferDuration;
                        } else {
                            playerBufferState.numSame = 0;
                        }
                    }
                }
            } catch (err) {
                console.error('error when monitoring player for buffering: ' + err);
                playerForMonitoringBuffering = null;
            }
        }
        if (!playerForMonitoringBuffering) {
            const playerAndState = getPlayerAndState();
            if (playerAndState && playerAndState.player && playerAndState.state) {
                playerForMonitoringBuffering = {
                    player: playerAndState.player,
                    state: playerAndState.state
                };
            }
        }
        const isLive = playerForMonitoringBuffering?.state?.props?.content?.type === 'live';
        if (playerBufferState.isLive && !isLive) {
            updateAdblockBanner({
                hasAds: false
            });
        }
        playerBufferState.isLive = isLive;
        setTimeout(monitorPlayerBuffering, playerForMonitoringBuffering ? PlayerBufferingDelay : PlayerBufferingDelay * 5);
    }
    function updateAdblockBanner(data) {
        const playerRootDiv = document.querySelector('.video-player');
        if (playerRootDiv != null) {
            let adBlockDiv = null;
            adBlockDiv = playerRootDiv.querySelector('.adblock-overlay');
            if (adBlockDiv == null) {
                adBlockDiv = document.createElement('div');
                adBlockDiv.className = 'adblock-overlay';
                adBlockDiv.innerHTML = '<div class="player-adblock-notice" style="color: white; background-color: rgba(0, 0, 0, 0.8); position: absolute; top: 0px; left: 0px; padding: 5px;"><p></p></div>';
                adBlockDiv.style.display = 'none';
                adBlockDiv.P = adBlockDiv.querySelector('p');
                playerRootDiv.appendChild(adBlockDiv);
            }
            if (adBlockDiv != null) {
                isActivelyStrippingAds = Boolean(data.isStrippingAdSegments);
                if (isActivelyStrippingAds) {
                    lastStrippingBannerTime = Date.now();
                }
                adBlockDiv.P.textContent = 'Blocking' + (data.isMidroll ? ' midroll' : '') + ' ads' + (data.isStrippingAdSegments ? ' (stripping)' : '');
                adBlockDiv.style.display = data.hasAds && playerBufferState.isLive ? 'block' : 'none';
            }
        }
    }
    function getPlayerAndState() {
        function findReactNode(root, constraint) {
            if (root.stateNode && constraint(root.stateNode)) {
                return root.stateNode;
            }
            let node = root.child;
            while (node) {
                const result = findReactNode(node, constraint);
                if (result) {
                    return result;
                }
                node = node.sibling;
            }
            return null;
        }
        function findReactRootNode() {
            let reactRootNode = null;
            const rootNode = document.querySelector('#root');
            if (rootNode && rootNode._reactRootContainer && rootNode._reactRootContainer._internalRoot && rootNode._reactRootContainer._internalRoot.current) {
                reactRootNode = rootNode._reactRootContainer._internalRoot.current;
            }
            if (reactRootNode == null && rootNode != null) {
                const containerName = Object.keys(rootNode).find(x => x.startsWith('__reactContainer'));
                if (containerName != null) {
                    reactRootNode = rootNode[containerName];
                }
            }
            return reactRootNode;
        }
        const reactRootNode = findReactRootNode();
        if (!reactRootNode) {
            return null;
        }
        let player = findReactNode(reactRootNode, node => node.setPlayerActive && node.props && node.props.mediaPlayerInstance);
        player = player && player.props && player.props.mediaPlayerInstance ? player.props.mediaPlayerInstance : null;
        if (player?.playerInstance) {
            player = player.playerInstance;
        }
        const playerState = findReactNode(reactRootNode, node => node.setSrc && node.setInitialPlaybackSettings);
        return {
            player: player,
            state: playerState
        };
    }
    function doTwitchPlayerTask(isPausePlay, isReload) {
        const playerAndState = getPlayerAndState();
        if (!playerAndState) {
            console.log('Could not find react root');
            return;
        }
        const player = playerAndState.player;
        const playerState = playerAndState.state;
        if (!player) {
            console.log('Could not find player');
            return;
        }
        if (!playerState) {
            console.log('Could not find player state');
            return;
        }
        if (player.isPaused() || player.core?.paused) {
            return;
        }
        playerBufferState.lastFixTime = Date.now();
        playerBufferState.numSame = 0;
        if (isPausePlay) {
            player.pause();
            setTimeout(() => {
                try {
                    const playPromise = player.play();
                    if (playPromise && typeof playPromise.catch === 'function') {
                        playPromise.catch(() => {});
                    }
                } catch {}
            }, 50);
            return;
        }
        if (isReload) {
            const lsKeyQuality = 'video-quality';
            const lsKeyMuted = 'video-muted';
            const lsKeyVolume = 'volume';
            let currentQualityLS = null;
            let currentMutedLS = null;
            let currentVolumeLS = null;
            try {
                currentQualityLS = localStorage.getItem(lsKeyQuality);
                currentMutedLS = localStorage.getItem(lsKeyMuted);
                currentVolumeLS = localStorage.getItem(lsKeyVolume);
                if (localStorageHookFailed && player?.core?.state) {
                    localStorage.setItem(lsKeyMuted, JSON.stringify({default:player.core.state.muted}));
                    localStorage.setItem(lsKeyVolume, player.core.state.volume);
                }
                if (localStorageHookFailed && player?.core?.state?.quality?.group) {
                    localStorage.setItem(lsKeyQuality, JSON.stringify({default:player.core.state.quality.group}));
                }
            } catch {}
            console.log('Reloading Twitch player');
            playerForMonitoringBuffering = null;
            playerState.setSrc({ isNewMediaPlayerInstance: true, refreshAccessToken: true });
            postTwitchWorkerMessage('TriggeredPlayerReload');
            if (localStorageHookFailed && (currentQualityLS || currentMutedLS || currentVolumeLS)) {
                setTimeout(() => {
                    try {
                        if (currentQualityLS) {
                            localStorage.setItem(lsKeyQuality, currentQualityLS);
                        }
                        if (currentMutedLS) {
                            localStorage.setItem(lsKeyMuted, currentMutedLS);
                        }
                        if (currentVolumeLS) {
                            localStorage.setItem(lsKeyVolume, currentVolumeLS);
                        }
                    } catch {}
                }, 3000);
            }
            return;
        }
    }
    window.reloadTwitchPlayer = () => {
        doTwitchPlayerTask(false, true);
    };
    function postTwitchWorkerMessage(key, value) {
        twitchWorkers.forEach((worker) => {
            worker.postMessage({key: key, value: value});
        });
    }
    async function handleWorkerFetchRequest(fetchRequest) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timerId = controller ? setTimeout(() => controller.abort(), 4500) : null;
        try {
            const opts = controller ? Object.assign({}, fetchRequest.options || {}, { signal: controller.signal }) : fetchRequest.options;
            const response = await window.realFetch(fetchRequest.url, opts);
            const responseBody = await response.text();
            const responseObject = {
                id: fetchRequest.id,
                status: response.status,
                statusText: response.statusText,
                headers: Object.fromEntries(response.headers.entries()),
                body: responseBody
            };
            return responseObject;
        } catch (error) {
            return {
                id: fetchRequest.id,
                error: error.message
            };
        } finally {
            if (timerId !== null) {
                clearTimeout(timerId);
            }
        }
    }
    function hookFetch() {
        const realFetch = window.fetch;
        window.realFetch = realFetch;
        function getHeaderValue(headers, key) {
            if (!headers || typeof headers !== 'object') {
                return undefined;
            }
            if (headers instanceof Headers) {
                return headers.get(key) ?? undefined;
            }
            if (Array.isArray(headers)) {
                const lowerKey = key.toLowerCase();
                for (let i = 0; i < headers.length; i++) {
                    if (Array.isArray(headers[i]) && typeof headers[i][0] === 'string' && headers[i][0].toLowerCase() === lowerKey) {
                        return headers[i][1];
                    }
                }
                return undefined;
            }
            const lowerKey = key.toLowerCase();
            for (const k in headers) {
                if (Object.prototype.hasOwnProperty.call(headers, k) && k.toLowerCase() === lowerKey) {
                    return headers[k];
                }
            }
            return undefined;
        }
        window.fetch = function(url, init, ...args) {
            const urlStr = typeof url === 'string'
                ? url
                : (url instanceof URL ? url.href : (typeof Request !== 'undefined' && url instanceof Request ? url.url : ''));
            const reqHeaders = init?.headers ?? (typeof Request !== 'undefined' && url instanceof Request ? url.headers : undefined);
            if (urlStr.includes('gql') && reqHeaders && typeof reqHeaders === 'object') {
                let deviceId = getHeaderValue(reqHeaders, 'X-Device-Id');
                if (typeof deviceId !== 'string') {
                    deviceId = getHeaderValue(reqHeaders, 'Device-ID');
                }
                if (typeof deviceId === 'string' && GQLDeviceID != deviceId) {
                    GQLDeviceID = deviceId;
                    postTwitchWorkerMessage('UpdateDeviceId', GQLDeviceID);
                }
                const clientVersionHeader = getHeaderValue(reqHeaders, 'Client-Version');
                if (typeof clientVersionHeader === 'string' && clientVersionHeader !== ClientVersion) {
                    postTwitchWorkerMessage('UpdateClientVersion', ClientVersion = clientVersionHeader);
                }
                const clientSessionHeader = getHeaderValue(reqHeaders, 'Client-Session-Id');
                if (typeof clientSessionHeader === 'string' && clientSessionHeader !== ClientSession) {
                    postTwitchWorkerMessage('UpdateClientSession', ClientSession = clientSessionHeader);
                }
                const clientIntegrityHeader = getHeaderValue(reqHeaders, 'Client-Integrity');
                if (typeof clientIntegrityHeader === 'string' && clientIntegrityHeader !== ClientIntegrityHeader) {
                    postTwitchWorkerMessage('UpdateClientIntegrityHeader', ClientIntegrityHeader = clientIntegrityHeader);
                }
                const authHeader = getHeaderValue(reqHeaders, 'Authorization');
                if (typeof authHeader === 'string' && authHeader !== AuthorizationHeader) {
                    postTwitchWorkerMessage('UpdateAuthorizationHeader', AuthorizationHeader = authHeader);
                }
                // Get rid of mini player above chat
                if (init && typeof init.body === 'string' && init.body.includes('PlaybackAccessToken') && init.body.includes('picture-by-picture')) {
                    init.body = '';
                }
                if (ForceAccessTokenPlayerType && init && typeof init.body === 'string' && init.body.includes('PlaybackAccessToken')) {
                    let replacedPlayerType = '';
                    let newBody = null;
                    try { newBody = JSON.parse(init.body); } catch {}
                    if (Array.isArray(newBody)) {
                        for (let i = 0; i < newBody.length; i++) {
                            if (newBody[i]?.variables?.playerType && newBody[i]?.variables?.playerType !== ForceAccessTokenPlayerType) {
                                replacedPlayerType = newBody[i].variables.playerType;
                                newBody[i].variables.playerType = ForceAccessTokenPlayerType;
                            }
                        }
                    } else {
                        if (newBody?.variables?.playerType && newBody?.variables?.playerType !== ForceAccessTokenPlayerType) {
                            replacedPlayerType = newBody.variables.playerType;
                            newBody.variables.playerType = ForceAccessTokenPlayerType;
                        }
                    }
                    if (replacedPlayerType) {
                        console.log(`Replaced '${replacedPlayerType}' player type with '${ForceAccessTokenPlayerType}' player type`);
                        init.body = JSON.stringify(newBody);
                    }
                }
            }
            return realFetch.apply(this, arguments);
        };
    }
    function onContentLoaded() {
        // This stops Twitch from pausing the player when in another tab and an ad shows.
        try {
            Object.defineProperty(document, 'visibilityState', {
                get() {
                    return 'visible';
                }
            });
        } catch {}
        try {
            Object.defineProperty(document, 'hidden', {
                get() {
                    return false;
                }
            });
        } catch {}
        const block = e => {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
        };
        let wasVideoPlaying = true;
        const visibilityChange = e => {
            const video = playerForMonitoringBuffering?.player?.getHTMLVideoElement?.()
                || document.querySelector('.video-player video')
                || document.getElementsByTagName('video')[0];
            if (video) {
                if (isTabActuallyHidden()) {
                    wasVideoPlaying = !video.paused && !video.ended;
                } else {
                    if (!playerBufferState.hasStreamStarted) {
                        playerBufferState.hasStreamStarted = true;
                    }
                    if (wasVideoPlaying && !video.ended && video.paused) {
                        const playPromise = video.play();
                        if (playPromise && typeof playPromise.catch === 'function') {
                            playPromise.catch(() => {});
                        }
                    }
                }
            }
            block(e);
        };
        document.addEventListener('visibilitychange', visibilityChange, true);
        document.addEventListener('webkitvisibilitychange', visibilityChange, true);
        document.addEventListener('mozvisibilitychange', visibilityChange, true);
        document.addEventListener('hasFocus', block, true);
        try {
            if (/Firefox/.test(navigator.userAgent)) {
                Object.defineProperty(document, 'mozHidden', {
                    get() {
                        return false;
                    }
                });
            } else {
                Object.defineProperty(document, 'webkitHidden', {
                    get() {
                        return false;
                    }
                });
            }
        } catch {}
        // Hooks for preserving volume / resolution
        try {
            const keysToCache = [
                'video-quality',
                'video-muted',
                'volume',
                'lowLatencyModeEnabled',// Low Latency
                'persistenceEnabled',// Mini Player
            ];
            const cachedValues = new Map();
            for (let i = 0; i < keysToCache.length; i++) {
                cachedValues.set(keysToCache[i], localStorage.getItem(keysToCache[i]));
            }
            const realSetItem = localStorage.setItem;
            localStorage.setItem = function(key, value) {
                if (cachedValues.has(key)) {
                    cachedValues.set(key, value);
                }
                realSetItem.apply(this, arguments);
            };
            const realGetItem = localStorage.getItem;
            localStorage.getItem = function(key) {
                if (cachedValues.has(key)) {
                    return cachedValues.get(key);
                }
                return realGetItem.apply(this, arguments);
            };
            if (!localStorage.getItem.toString().includes(Object.keys({cachedValues})[0])) {
                // These hooks are useful to preserve player state on player reload
                // Firefox doesn't allow hooking of localStorage functions but chrome does
                localStorageHookFailed = true;
            }
        } catch (err) {
            console.log('localStorageHooks failed ' + err);
            localStorageHookFailed = true;
        }
    }
    declareOptions(window);
    hookWindowWorker();
    hookFetch();
    if (PlayerBufferingFix) {
        monitorPlayerBuffering();
    }
    if (document.readyState === "complete" || document.readyState === "loaded" || document.readyState === "interactive") {
        onContentLoaded();
    } else {
        window.addEventListener("DOMContentLoaded", function() {
            onContentLoaded();
        });
    }
    window.simulateAds = (depth) => {
        if (depth === undefined || depth < 0) {
            console.log('Ad depth parameter required (0 = no simulated ad, 1+ = use backup player for given depth)');
            return;
        }
        postTwitchWorkerMessage('SimulateAds', depth);
    };
    window.allSegmentsAreAdSegments = () => {
        postTwitchWorkerMessage('AllSegmentsAreAdSegments');
    };
})();
