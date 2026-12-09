import { GAME_SPECS } from '@/core/specs/tables';
import { useApp } from '@/state/store';

const SECTIONS: { game: 'chinese8' | 'nineball' | 'snooker'; items: string[] }[] = [
  {
    game: 'chinese8',
    items: [
      '球台内沿 2540 × 1270 mm，球径 57.15 mm；置球点距顶库 635 mm，开球线距底库 450 mm。',
      '开球：母球置于开球线后。须有球落袋或至少 4 颗目标球碰库，否则为开球犯规，对手获得线后自由球。',
      '开球后球局仍为开放；击打 8 号球无需指袋。',
      '开放球局中合法打进某一种花色的球后，该花色即为本方球组，球局关闭。',
      '母球必须先碰到本方球组；本方球全部打进后必须先碰 8 号球。',
      '碰球后须有球落袋，或有球（含母球）碰到库边，否则犯规。',
      '犯规（母球落袋或出界、先碰非目标球、碰球后无球碰库、目标球离开球台等）后，对手获得自由球；开球犯规为线后自由球。',
      '跳离台面的目标球不再摆回；8 号球离开球台判负。',
      '本方球未清完就打进 8 号球、打进 8 号球的同时犯规、打进最后一颗本方球的同时打进 8 号球，均判负。',
      '合法打进 8 号球即获胜。',
    ],
  },
  {
    game: 'nineball',
    items: [
      '9 颗目标球摆成菱形：1 号球在顶点，9 号球位于菱形正中并压在置球点上。',
      '开球：母球置于开球线后，必须先碰 1 号球；须有球落袋或至少 4 颗目标球碰库，否则开球犯规。',
      '每一杆母球必须先碰到台面上号码最小的球。',
      '碰球后须有球落袋或有球碰库，否则犯规。',
      '合法打进 9 号球即获胜（包括开球与组合球）。',
      '犯规后对手获得全台自由球；9 号球在犯规或推杆时落袋，须放回置球点。',
      '推杆（Push Out）：仅在合法开球之后的第一杆可用，必须事先声明；推杆时不受"先碰最小号球"和"碰球后须碰库"限制；推杆结束后由对手决定由谁击球。',
      '同一局内连续三次犯规（期间没有合法击球）判负。',
    ],
  },
  {
    game: 'snooker',
    items: [
      '球台内沿 3569 × 1778 mm，球径 52.5 mm；开球线距底库 737 mm，D 区半径 292 mm。',
      '开球时母球置于 D 区。',
      '红球与彩球交替击打：打进红球得 1 分，随后可击打任意彩球，按该彩球分值计分并将其复位。',
      '红球全部打进后，按黄(2)、绿(3)、棕(4)、蓝(5)、粉(6)、黑(7)的顺序清彩，彩球不再复位。',
      '母球必须先碰到"活球"（当前该打的那颗球）。',
      '犯规罚分：最低 4 分；涉及蓝球、粉球、黑球或活球分值更高时取高者。罚分加给对手。',
      '母球落袋或离开球台后，对手在 D 区获得手中球。',
      '罚失（Foul and a Miss）：未先碰到活球且没有球落袋时判罚，对手可以选择自己击球，或要求所有球复位后由原击球方重打。',
      '自由球：犯规后上手方被斯诺克时，可以指定任意一颗球当作活球。',
      '只剩黑球且分差超过 7 分时本局结束；最后一颗黑球入袋或犯规后比分持平，则黑球重置并由对手击打。',
      '任何时候都可以认输。',
    ],
  },
];

export function RulesView() {
  const setScreen = useApp((s) => s.setScreen);

  return (
    <div className="h-full w-full overflow-y-auto bg-neutral-950 px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto w-full max-w-4xl">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-neutral-100">玩法规则</h2>
          <button
            onClick={() => setScreen('lobby')}
            className="rounded-lg bg-neutral-800 px-4 py-2 text-sm text-neutral-200 hover:bg-neutral-700"
          >
            返回大厅
          </button>
        </div>
        <p className="mt-2 text-sm text-neutral-400">
          以下文字规则与游戏中的自动裁判判定保持一致。
        </p>

        {SECTIONS.map((s) => {
          const spec = GAME_SPECS[s.game];
          return (
            <div
              key={s.game}
              className="mt-6 rounded-xl border border-neutral-800 bg-neutral-900 p-4 sm:p-5"
            >
              <div className="text-lg font-semibold text-neutral-100">{spec.label}</div>
              <div className="mt-1 text-xs text-neutral-400">
                规则来源：{spec.ruleName} {spec.ruleVersion}（{spec.ruleSource}）
              </div>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-neutral-300">
                {s.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          );
        })}

        <div className="mt-6 rounded-xl border border-neutral-800 bg-neutral-900 p-4 sm:p-5 text-sm text-neutral-400">
          <div className="font-semibold text-neutral-200">实现说明</div>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>物理引擎对所有模式（练习、对战、瞄准线与目标球方向开关）使用完全相同的参数与计算逻辑，辅助功能不改变物理结果。</li>
            <li>"目标球方向"黄线是纯几何参考（两球心连线方向），不含旋转、投掷效应与杆偏，也不考虑目标球之后与其它球或库边的碰撞。</li>
            <li>出杆动画结束后自动进入观察模式，球滚动期间可自由移动视角；相机不会跟随白球，也没有慢动作与回放。</li>
            <li>本版本不支持跳球物理，因此"球跳离台面"只能由出界判定通道处理，不会真实发生跳球。</li>
            <li>斯诺克的"罚失"由自动裁判按保守规则判定（未碰到活球且无球落袋），真实比赛由裁判判断击球者是否尽力。</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
