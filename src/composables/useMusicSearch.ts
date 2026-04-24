/**
 * 搜索模块：负责多音源检索、分页加载、结果去重与搜索状态管理。
 * App 只负责触发与消费结果，不直接耦合具体音源 API 细节。
 */
import { computed, reactive, ref } from "vue";
import { searchKuwoTracks, searchMiguTracks, searchNeteaseTracks, searchQQTracks } from "../services/musicApi";
import type { Source, Track } from "../types/music";
import { interleaveTracks } from "../utils/music";

interface UseMusicSearchOptions {
  t: (key: string) => string;
  showToast: (message: string) => void;
}

export function useMusicSearch({ t, showToast }: UseMusicSearchOptions) {
  const perSourceLimit = ref(10);
  const enabledSources = reactive<Record<Source, boolean>>({ migu: true, netease: true, qq: true, kuwo: true });
  const perSourceCurrentLimit = reactive<Record<Source, number>>({ migu: 10, netease: 10, qq: 10, kuwo: 10 });
  const perSourcePage = reactive<Record<Source, number>>({ migu: 1, netease: 1, qq: 1, kuwo: 1 });

  const searchKeyword = ref("");
  const searchResults = ref<Track[]>([]);
  const searchInProgress = ref(false);
  const noMoreResults = ref(false);
  const searchStatus = ref("");

  const trackMap = new Map<string, Track>();
  let searchRequestId = 0;

  const enabledSourceList = computed(() => (Object.keys(enabledSources) as Source[]).filter((k) => enabledSources[k]));
  const interleavedResults = computed(() => interleaveTracks(searchResults.value));

  const appendUniqueTracks = (tracks: Track[]) => {
    let added = 0;
    for (const track of tracks) {
      if (trackMap.has(track.uid)) continue;
      trackMap.set(track.uid, track);
      searchResults.value.push(track);
      added += 1;
    }
    return added;
  };

  async function searchMigu(kw: string, limit: number) {
    try {
      return appendUniqueTracks(await searchMiguTracks(kw, limit));
    } catch (error) {
      console.error("migu", error);
      return 0;
    }
  }

  async function searchNetease(kw: string, page: number, num: number) {
    try {
      return appendUniqueTracks(await searchNeteaseTracks(kw, page, num));
    } catch (error) {
      console.error("netease", error);
      return 0;
    }
  }

  async function searchQQ(kw: string, limit: number) {
    try {
      return appendUniqueTracks(await searchQQTracks(kw, limit));
    } catch (error) {
      console.error("qq", error);
      return 0;
    }
  }

  async function searchKuwo(kw: string, limit: number) {
    try {
      return appendUniqueTracks(await searchKuwoTracks(kw, limit));
    } catch (error) {
      console.error("kuwo", error);
      return 0;
    }
  }

  function resetSearch() {
    (Object.keys(perSourceCurrentLimit) as Source[]).forEach((k) => {
      perSourceCurrentLimit[k] = perSourceLimit.value;
    });
    (Object.keys(perSourcePage) as Source[]).forEach((k) => {
      perSourcePage[k] = 1;
    });
    searchResults.value = [];
    trackMap.clear();
    noMoreResults.value = false;
  }

  async function searchAllSources(reset: boolean) {
    if (!searchKeyword.value.trim()) {
      showToast(t("toastNeedKeyword"));
      return 0;
    }
    if (!enabledSourceList.value.length) {
      showToast(t("searchStatusNoSource"));
      return 0;
    }

    const reqId = ++searchRequestId;
    searchInProgress.value = true;
    searchStatus.value = t("searchStatusSearching");

    if (reset) resetSearch();

    const kw = searchKeyword.value.trim();
    const tasks: Promise<number>[] = [];
    for (const source of enabledSourceList.value) {
      const limit = perSourceCurrentLimit[source] || perSourceLimit.value;
      if (source === "migu") tasks.push(searchMigu(kw, limit));
      if (source === "netease") tasks.push(searchNetease(kw, perSourcePage.netease || 1, perSourceLimit.value));
      if (source === "qq") tasks.push(searchQQ(kw, limit));
      if (source === "kuwo") tasks.push(searchKuwo(kw, limit));
    }

    let added = 0;
    try {
      const result = await Promise.all(tasks);
      if (reqId !== searchRequestId) return 0;
      added = result.reduce((acc, count) => acc + (count || 0), 0);
    } catch (error) {
      if (reqId !== searchRequestId) return 0;
      console.error(error);
      showToast(t("toastSearchError"));
    }

    if (reqId !== searchRequestId) return 0;

    searchInProgress.value = false;
    searchStatus.value = t("searchStatusDone");

    if (!reset) {
      if (added === 0) {
        noMoreResults.value = true;
        showToast(t("toastNoMore"));
      } else {
        noMoreResults.value = false;
      }
    }

    return added;
  }

  async function requestMoreResults() {
    if (!enabledSourceList.value.length) return 0;
    for (const source of enabledSourceList.value) {
      if (source === "netease") perSourcePage.netease += 1;
      else perSourceCurrentLimit[source] += perSourceLimit.value;
    }
    return searchAllSources(false);
  }

  async function submitSearch() {
    noMoreResults.value = false;
    return searchAllSources(true);
  }

  function canAutoLoadMore() {
    return !searchInProgress.value && !noMoreResults.value;
  }

  function setIdleStatus() {
    searchStatus.value = t("searchStatusIdle");
  }

  return {
    perSourceLimit,
    enabledSources,
    perSourceCurrentLimit,
    perSourcePage,
    searchKeyword,
    searchResults,
    searchInProgress,
    noMoreResults,
    searchStatus,
    enabledSourceList,
    interleavedResults,
    searchAllSources,
    requestMoreResults,
    submitSearch,
    canAutoLoadMore,
    setIdleStatus,
  };
}
