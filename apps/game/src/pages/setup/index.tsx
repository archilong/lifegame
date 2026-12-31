import { useMemo, useState } from "react";
import Taro from "@tarojs/taro";
import type { CustomStartConfig, FamilyClass, Gender } from "@lifegame/schema";
import {
  content,
  decodeFateCode,
  startCustomLife,
  startNewLife,
} from "../../services/game-service";
import { getSessionHolder, platformStorage } from "../../services/platform-storage";
import { playSfx, unlockAudio } from "../../services/sfx-service";
import { isBgmEnabled, resolveBgmTheme, setBgmTheme } from "../../services/bgm-service";

const FAMILY_PREVIEW: Record<string, Record<Gender, string>> = {
  start_1978_wuhan: {
    male: "档案开篇：1978 年秋生于武汉老国营厂红砖家属院。父亲在车间做技工，母亲在棉纺厂倒班，江风和汽笛声里，家里攒着供你读书的劲。",
    female: "档案开篇：1978 年秋生于武汉老国营厂红砖家属院。父母都在老厂做工，大院邻里热络，屋里煤炉常年暖着，盼你走出比上一代更宽的路。",
  },
  start_1998_suzhou: {
    male: "档案开篇：1998 年秋生于苏州老城水巷人家。桥头外正建起第一批工业园区玻璃厂房，父母起早贪黑操持生计，眼里满是对千禧新世界的盼头。",
    female: "档案开篇：1998 年秋生于苏州老城水巷人家。青石板巷里桂花飘香，城东园区灯火渐亮，你在传统江南烟火与现代浪潮的交界处长大。",
  },
  start_1962_shenyang: {
    male: "档案开篇：1962 年深秋生于沈阳铁西工人村红砖楼。父亲是重型机械厂车工，母亲在厂区托儿所帮忙，高炉白雾与雪地煤炉陪你长大。",
    female: "档案开篇：1962 年深秋生于沈阳铁西工人村红砖楼。大厂子弟院里邻里互帮互衬，父母盼你学一身实在本事，在时代大风大浪里站稳脚。",
  },
  start_1988_chengdu: {
    male: "档案开篇：1988 年秋生于成都老城梧桐街巷。巷口老茶馆竹椅常满，父母操持着街坊小本生意，家里既盼你过得安逸，也望你能闯出一番天地。",
    female: "档案开篇：1988 年秋生于成都老城梧桐街巷。青瓦茶香与城南新修的大道交织，你在不紧不慢的巴蜀烟火与西部新浪潮间长大。",
  },
  start_1912_shanghai: {
    male: "档案开篇：1912 年秋生于上海石库门弄堂。外滩钟声与报童吆喝交织，家里在老城厢做小本洋货行当，盼你学一门商贸或实在手艺。",
    female: "档案开篇：1912 年秋生于上海石库门弄堂。新式女学与旧家规并存，你在十里洋场的风云变幻里练出一双辨识世道的眼睛。",
  },
  start_1926_beiping: {
    male: "档案开篇：1926 年秋生于北平西城青砖胡同。槐花树下书声琅琅，父母守着老书铺与旧规矩，可城外烽烟与南迁的书桌已在酝酿。",
    female: "档案开篇：1926 年秋生于北平西城青砖胡同。白话报刊与京韵茶馆交错，你在旧都文脉与乱世风云的夹缝中学会独当一面。",
  },
  start_2027_shanghai: {
    male: "档案开篇（未来推演）：2027 年秋生于上海滨江高密度社区。无人电车与个体智能助教已是日常，效率与人的不可替代性成了新考题。",
    female: "档案开篇（未来推演）：2027 年秋生于上海滨江高密度社区。算力枢纽与百岁医学重塑了职业阶梯，你在人机协作的时代寻找自己的答案。",
  },
  start_2027_chengdu: {
    male: "档案开篇（未来推演）：2027 年秋生于成都公园绿道社区。盖碗茶旁连着全球远程协作网，慢城烟火与跨界创造在此奇妙共存。",
    female: "档案开篇（未来推演）：2027 年秋生于成都公园绿道社区。算法越发达，面对面的真实温度越稀缺，你在松弛与进取之间丈量一生。",
  },
};

const CUSTOM_YEARS = [1912, 1926, 1962, 1978, 1988, 1998, 2027];
const CUSTOM_CITIES = [
  { id: "wuhan", label: "武汉" },
  { id: "suzhou", label: "苏州" },
  { id: "shenyang", label: "沈阳" },
  { id: "chengdu", label: "成都" },
  { id: "shanghai", label: "上海" },
  { id: "beijing", label: "北京" },
  { id: "guangzhou", label: "广州" },
  { id: "lanzhou", label: "兰州" },
];
const FAMILY_CLASSES: Array<{ key: FamilyClass; label: string }> = [
  { key: "poor", label: "清贫" },
  { key: "modest", label: "温饱" },
  { key: "middle", label: "小康" },
  { key: "well_off", label: "殷实" },
];
const FATHER_JOBS = ["国营车工", "中学教师", "个体商贩", "机关科员", "务农谋生"];
const MOTHER_JOBS = ["棉纺女工", "医院护士", "街坊掌柜", "小学教员", "居家操持"];
const TALENT_PRESETS: Array<{
  key: string;
  label: string;
  personality: string;
  flags: string[];
}> = [
  { key: "study", label: "书卷气", personality: "好学沉静", flags: ["early_reader"] },
  { key: "craft", label: "机械灵巧", personality: "手巧踏实", flags: ["sy_craft_seed"] },
  { key: "social", label: "人情练达", personality: "热忱活络", flags: ["cd_business_sense"] },
  { key: "home", label: "恋家重情", personality: "恋家", flags: ["reliable_youth_rep"] },
];

type SetupTabKey = "pair1" | "pair2" | "republic" | "future" | "custom";

function resolveEraPackIdForYear(year: number): string {
  if (year <= 1948) return "era-1900-1948";
  if (year >= 2027) return "era-2027-2060";
  return "era-1978-2026";
}

export default function SetupPage() {
  const allStarts = useMemo(
    () =>
      content.eraPacks.flatMap((ep) =>
        ep.featuredStarts.map((fs) => ({ ...fs, eraPackId: ep.id })),
      ),
    [],
  );

  const initialStartId = (() => {
    try {
      const params = Taro.getCurrentInstance().router?.params;
      if (params?.startId && allStarts.some((s) => s.id === params.startId)) {
        return params.startId;
      }
    } catch {
      // ignore
    }
    return allStarts[0]?.id ?? "start_1978_wuhan";
  })();

  const initialTab: SetupTabKey =
    initialStartId === "start_1962_shenyang" || initialStartId === "start_1988_chengdu"
      ? "pair2"
      : initialStartId === "start_1912_shanghai" || initialStartId === "start_1926_beiping"
        ? "republic"
        : initialStartId === "start_2027_shanghai" || initialStartId === "start_2027_chengdu"
          ? "future"
          : "pair1";

  const [tabKey, setTabKey] = useState<SetupTabKey>(initialTab);
  const [selectedId, setSelectedId] = useState<string>(initialStartId);
  const [gender, setGender] = useState<Gender>("male");

  // Phase 3：真·自定义沙盒状态
  const [customYear, setCustomYear] = useState<number>(1988);
  const [customCity, setCustomCity] = useState<string>("wuhan");
  const [customClass, setCustomClass] = useState<FamilyClass>("modest");
  const [fatherJob, setFatherJob] = useState<string>("国营车工");
  const [motherJob, setMotherJob] = useState<string>("医院护士");
  const [eduAttitude, setEduAttitude] = useState<"support" | "neutral" | "oppose">("support");
  const [talentKey, setTalentKey] = useState<string>("study");
  const [fateCodeInput, setFateCodeInput] = useState<string>("");
  const [fateCodeMsg, setFateCodeMsg] = useState<string>("");

  const visibleStarts = useMemo(() => {
    if (tabKey === "pair2") {
      return allStarts.filter(
        (s) => s.id === "start_1962_shenyang" || s.id === "start_1988_chengdu",
      );
    }
    if (tabKey === "republic") {
      return allStarts.filter((s) => s.eraPackId === "era-1900-1948");
    }
    if (tabKey === "future") {
      return allStarts.filter((s) => s.eraPackId === "era-2027-2060");
    }
    return allStarts.filter(
      (s) => s.id === "start_1978_wuhan" || s.id === "start_1998_suzhou",
    );
  }, [allStarts, tabKey]);

  const selectedStart =
    allStarts.find((s) => s.id === selectedId) ?? visibleStarts[0] ?? allStarts[0];

  const handleSwitchTab = (nextTab: SetupTabKey) => {
    playSfx("tap");
    setTabKey(nextTab);
    if (nextTab !== "custom") {
      const firstId =
        nextTab === "pair2"
          ? "start_1962_shenyang"
          : nextTab === "republic"
            ? "start_1912_shanghai"
            : nextTab === "future"
              ? "start_2027_shanghai"
              : "start_1978_wuhan";
      const found = allStarts.find((s) => s.id === firstId);
      if (found) {
        setSelectedId(found.id);
        if (isBgmEnabled()) {
          setBgmTheme(
            resolveBgmTheme({ locationId: found.locationId, eraPackId: found.eraPackId }),
          );
        }
      }
    }
  };

  const handleSelectStart = (id: string, locationId: string, eraPackId: string) => {
    playSfx("paper");
    setSelectedId(id);
    if (isBgmEnabled()) {
      setBgmTheme(resolveBgmTheme({ locationId, eraPackId }));
    }
  };

  const handleBeginStandard = () => {
    if (!selectedStart) return;
    unlockAudio();
    playSfx("chime");
    if (isBgmEnabled()) {
      setBgmTheme(
        resolveBgmTheme({
          locationId: selectedStart.locationId,
          eraPackId: selectedStart.eraPackId,
        }),
      );
    }
    const seed = Math.floor(Date.now() % 2147483647);
    const session = startNewLife(
      platformStorage,
      {
        gender,
        birthYear: selectedStart.birthYear,
        birthMonth: selectedStart.birthMonth,
        birthDay: 1,
        locationId: selectedStart.locationId,
        eraPackId: selectedStart.eraPackId,
        featuredStartId: selectedStart.id,
      },
      seed,
    );
    getSessionHolder().__lifegameSession = session;
    Taro.redirectTo({ url: "/pages/play/index?fresh=1" });
  };

  const handleBeginCustom = () => {
    const targetEraPackId = resolveEraPackIdForYear(customYear);
    unlockAudio();
    playSfx("chime");
    if (isBgmEnabled()) {
      setBgmTheme(resolveBgmTheme({ locationId: customCity, eraPackId: targetEraPackId }));
    }
    const talent = TALENT_PRESETS.find((t) => t.key === talentKey) ?? TALENT_PRESETS[0]!;
    const seed = Math.floor(Date.now() % 2147483647);
    const config: CustomStartConfig = {
      gender,
      birthYear: customYear,
      birthMonth: 9,
      birthDay: 1,
      startingAge: 0,
      locationId: customCity,
      familyClass: customClass,
      members: [
        {
          relation: "父亲",
          alive: true,
          health: 78,
          job: fatherJob,
          education: /教师|科员/.test(fatherJob) ? "大专/本科" : "高中/中专",
          familyClass: customClass,
          closeness: 68,
          support: customClass === "well_off" ? 82 : customClass === "middle" ? 68 : 54,
          educationAttitude: eduAttitude,
          migrationAttitude: "neutral",
          careBurden: "none",
          livingTogether: true,
        },
        {
          relation: "母亲",
          alive: true,
          health: 80,
          job: motherJob,
          education: /护士|教员/.test(motherJob) ? "大专/本科" : "高中/中专",
          familyClass: customClass,
          closeness: 76,
          support: customClass === "well_off" ? 80 : customClass === "middle" ? 66 : 56,
          educationAttitude: eduAttitude,
          migrationAttitude: "neutral",
          careBurden: "none",
          livingTogether: true,
        },
      ],
      tags: [`era:${targetEraPackId}`],
      flags: [...talent.flags],
      personality: [talent.personality],
      worldRules: {
        historyMode: "on",
        projectionsEnabled: true,
        eventDensity: "standard",
        luckBias: "standard",
        resultTransparency: "qualitative",
        videoQuality: "standard",
        audio: "on",
      },
      seed,
      note: "",
    };
    const session = startCustomLife(platformStorage, config, {
      lifeMode: "custom",
      eraPackId: targetEraPackId,
    });
    getSessionHolder().__lifegameSession = session;
    Taro.redirectTo({ url: "/pages/play/index" });
  };

  const handleLoadFateCode = () => {
    const decoded = decodeFateCode(fateCodeInput);
    if (!decoded) {
      setFateCodeMsg("命运代码格式有误，请粘贴完整的 LG3 或 LS2 代码。");
      return;
    }
    const targetEraPackId = decoded.eraPackId ?? resolveEraPackIdForYear(decoded.birthYear);
    unlockAudio();
    playSfx("chime");
    if (isBgmEnabled()) {
      setBgmTheme(
        resolveBgmTheme({ locationId: decoded.locationId, eraPackId: targetEraPackId }),
      );
    }
    if (decoded.kind === "custom" && decoded.customConfig) {
      const session = startCustomLife(platformStorage, decoded.customConfig, {
        lifeMode: "custom",
        eraPackId: targetEraPackId,
      });
      getSessionHolder().__lifegameSession = session;
      Taro.redirectTo({ url: "/pages/play/index" });
      return;
    }
    const session = startNewLife(
      platformStorage,
      {
        gender: decoded.gender,
        birthYear: decoded.birthYear,
        birthMonth: 9,
        birthDay: 1,
        locationId: decoded.locationId,
        eraPackId: targetEraPackId,
        featuredStartId: decoded.featuredStartId,
      },
      decoded.seed,
    );
    getSessionHolder().__lifegameSession = session;
    Taro.redirectTo({
      url: decoded.featuredStartId ? "/pages/play/index?fresh=1" : "/pages/play/index",
    });
  };

  return (
    <div className="stage-shell">
      <div className="stage-frame">
        <div className="setup-layout">
          <div className="setup-header">
            <button
              type="button"
              className="hud-pill"
              onClick={() => {
                playSfx("tap");
                Taro.navigateBack().catch(() => Taro.reLaunch({ url: "/pages/index/index" }));
              }}
            >
              ← 返回
            </button>
            <div className="setup-header__title">选择时代起点</div>
            <div style={{ fontSize: 13, color: "#d5ab63" }}>
              {tabKey === "custom" ? "沙盒定制" : "双城对照"}
            </div>
          </div>

          <div className="era-tab-strip">
            <button
              type="button"
              className={`era-strip-btn ${tabKey === "pair1" ? "era-strip-btn--active" : ""}`}
              onClick={() => handleSwitchTab("pair1")}
            >
              武苏·改开
            </button>
            <button
              type="button"
              className={`era-strip-btn ${tabKey === "pair2" ? "era-strip-btn--active" : ""}`}
              onClick={() => handleSwitchTab("pair2")}
            >
              沈蓉·双卷
            </button>
            <button
              type="button"
              className={`era-strip-btn ${tabKey === "republic" ? "era-strip-btn--active" : ""}`}
              onClick={() => handleSwitchTab("republic")}
            >
              民国·1912
            </button>
            <button
              type="button"
              className={`era-strip-btn ${tabKey === "future" ? "era-strip-btn--active" : ""}`}
              onClick={() => handleSwitchTab("future")}
            >
              未来·推演
            </button>
            <button
              type="button"
              className={`era-strip-btn ${tabKey === "custom" ? "era-strip-btn--active" : ""}`}
              onClick={() => handleSwitchTab("custom")}
            >
              ✦ 自定义
            </button>
          </div>

          {tabKey !== "custom" ? (
            <>
              <div className="setup-cards-col">
                {visibleStarts.map((item) => {
                  const active = item.id === selectedId;
                  return (
                    <div
                      key={item.id}
                      className={`era-card ${active ? "era-card--selected" : ""}`}
                      onClick={() => handleSelectStart(item.id, item.locationId, item.eraPackId)}
                    >
                      <img className="era-card__bg" src={item.bgAsset} alt={item.title} />
                      <div className="era-card__shade" />
                      <div className="era-card__content">
                        <div className="era-card__badge">{item.eraLabel}</div>
                        <div className="era-card__title">{item.title}</div>
                        <div className="era-card__sub">{item.subtitle}</div>
                        <div className="era-card__desc">{item.atmosphere}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="setup-bottom">
                <div className="setup-gender-row">
                  <span style={{ fontSize: 15, fontWeight: 600, color: "#d5ab63" }}>档案性别</span>
                  <div className="gender-pills">
                    <button
                      type="button"
                      className={`gender-pill ${gender === "male" ? "gender-pill--active" : ""}`}
                      onClick={() => {
                        playSfx("tap");
                        setGender("male");
                      }}
                    >
                      男
                    </button>
                    <button
                      type="button"
                      className={`gender-pill ${gender === "female" ? "gender-pill--active" : ""}`}
                      onClick={() => {
                        playSfx("tap");
                        setGender("female");
                      }}
                    >
                      女
                    </button>
                  </div>
                </div>

                <div className="setup-preview-note">
                  {selectedStart
                    ? FAMILY_PREVIEW[selectedStart.id]?.[gender] ?? selectedStart.atmosphere
                    : ""}
                </div>

                <button type="button" className="btn-cinnabar" onClick={handleBeginStandard}>
                  推开这一年的门
                </button>
              </div>
            </>
          ) : (
            <div className="custom-sandbox-wrap">
              <div className="custom-sandbox-scroll">
                <div className="custom-section">
                  <div className="custom-section__label">出生年份与性别</div>
                  <div className="custom-chip-row">
                    {CUSTOM_YEARS.map((y) => (
                      <button
                        key={y}
                        type="button"
                        className={`sandbox-chip ${customYear === y ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setCustomYear(y);
                        }}
                      >
                        {y}年
                      </button>
                    ))}
                  </div>
                  <div className="custom-chip-row" style={{ marginTop: 6 }}>
                    {(["male", "female"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        className={`sandbox-chip ${gender === g ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setGender(g);
                        }}
                      >
                        {g === "male" ? "男" : "女"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="custom-section">
                  <div className="custom-section__label">出生城市（全 8 城）</div>
                  <div className="custom-chip-row">
                    {CUSTOM_CITIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`sandbox-chip ${customCity === c.id ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setCustomCity(c.id);
                        }}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="custom-section">
                  <div className="custom-section__label">原生家底与父母职业（接入局内活人）</div>
                  <div className="custom-chip-row">
                    {FAMILY_CLASSES.map((fc) => (
                      <button
                        key={fc.key}
                        type="button"
                        className={`sandbox-chip ${customClass === fc.key ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setCustomClass(fc.key);
                        }}
                      >
                        {fc.label}
                      </button>
                    ))}
                  </div>
                  <div className="custom-sub-label">父亲职业</div>
                  <div className="custom-chip-row">
                    {FATHER_JOBS.map((job) => (
                      <button
                        key={job}
                        type="button"
                        className={`sandbox-chip ${fatherJob === job ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setFatherJob(job);
                        }}
                      >
                        {job}
                      </button>
                    ))}
                  </div>
                  <div className="custom-sub-label">母亲职业</div>
                  <div className="custom-chip-row">
                    {MOTHER_JOBS.map((job) => (
                      <button
                        key={job}
                        type="button"
                        className={`sandbox-chip ${motherJob === job ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setMotherJob(job);
                        }}
                      >
                        {job}
                      </button>
                    ))}
                  </div>
                  <div className="custom-sub-label">家风与求学态度</div>
                  <div className="custom-chip-row">
                    {[
                      { key: "support", label: "全力供读" },
                      { key: "neutral", label: "顺其自然" },
                      { key: "oppose", label: "早日谋生" },
                    ].map((att) => (
                      <button
                        key={att.key}
                        type="button"
                        className={`sandbox-chip ${eduAttitude === att.key ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setEduAttitude(att.key as "support" | "neutral" | "oppose");
                        }}
                      >
                        {att.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="custom-section">
                  <div className="custom-section__label">童年性格底色（解锁对应剧情线）</div>
                  <div className="custom-chip-row">
                    {TALENT_PRESETS.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={`sandbox-chip ${talentKey === t.key ? "sandbox-chip--active" : ""}`}
                        onClick={() => {
                          playSfx("tap");
                          setTalentKey(t.key);
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="custom-section">
                  <div className="custom-section__label">粘贴命运代码（同起点同种子挑战）</div>
                  <div className="fate-code-row">
                    <input
                      type="text"
                      className="fate-code-input"
                      placeholder="粘贴 LG3... 或 LS2... 代码"
                      value={fateCodeInput}
                      onChange={(e) => {
                        setFateCodeInput(e.target.value);
                        setFateCodeMsg("");
                      }}
                    />
                    <button
                      type="button"
                      className="fate-code-btn"
                      onClick={handleLoadFateCode}
                    >
                      载入
                    </button>
                  </div>
                  {fateCodeMsg && (
                    <div style={{ fontSize: 12, color: "#f08a7a", marginTop: 4 }}>{fateCodeMsg}</div>
                  )}
                </div>
              </div>

              <button type="button" className="btn-cinnabar" onClick={handleBeginCustom}>
                按此档案推开时代之门
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
