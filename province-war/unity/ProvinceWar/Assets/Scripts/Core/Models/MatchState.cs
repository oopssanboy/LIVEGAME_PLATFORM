using System;

namespace ProvinceWar.Core.Models
{
    /// <summary>
    /// Trạng thái đầy đủ của một trận đấu (client-side).
    /// </summary>
    [Serializable]
    public class MatchState
    {
        public string MatchId { get; set; }
        public string SessionId { get; set; }
        public MatchPhase Phase { get; set; } = MatchPhase.Lobby;
        public int TimeLeft { get; set; }
        public float RopePosition { get; set; }
        public SideState SideA { get; set; } = new SideState();
        public SideState SideB { get; set; } = new SideState();
        public string Winner { get; set; }
        public string EndReason { get; set; }
        public int Version { get; set; }

        public void UpdateFromTick(TickEvent tick)
        {
            Phase = ParsePhase(tick.phase);
            TimeLeft = tick.time_left;
            RopePosition = tick.rope;
            Version = tick.version;

            // Null guard: sides có thể null nếu event bị lỗi
            if (tick.sides != null)
            {
                SideA.UpdateFromData(tick.sides.A);
                SideB.UpdateFromData(tick.sides.B);
            }
        }

        public void UpdateFromPhaseChanged(PhaseChangedEvent phaseEvent)
        {
            Phase = ParsePhase(phaseEvent.phase);
            TimeLeft = phaseEvent.duration;
        }

        public void UpdateFromStarted(MatchStartedEvent started)
        {
            Phase = ParsePhase(started.phase);
            TimeLeft = started.duration;
            SideA.RegionName = started.side_a.name;
            SideB.RegionName = started.side_b.name;
        }

        public void UpdateFromEnded(MatchEndedEvent ended)
        {
            Phase = MatchPhase.Result;
            Winner = ended.winner;
            EndReason = ended.end_reason;
            RopePosition = ended.final_rope;
        }

        private MatchPhase ParsePhase(string phaseStr)
        {
            return phaseStr switch
            {
                "LOBBY" => MatchPhase.Lobby,
                "COUNTDOWN" => MatchPhase.Countdown,
                "FIGHTING" => MatchPhase.Fighting,
                "OVERTIME" => MatchPhase.Overtime,
                "RESULT" => MatchPhase.Result,
                "INTERMISSION" => MatchPhase.Intermission,
                "PAUSED" => MatchPhase.Paused,
                "CANCELLED" => MatchPhase.Cancelled,
                _ => MatchPhase.Lobby
            };
        }
    }

    [Serializable]
    public class SideState
    {
        public string RegionCode { get; set; }
        public string RegionName { get; set; }
        public int ActiveViewers { get; set; }
        public float EffectiveForce { get; set; }
        public float Handicap { get; set; }

        public void UpdateFromData(SideStateData data)
        {
            if (data == null) return;
            RegionCode = data.region;
            RegionName = data.region_name;
            ActiveViewers = data.active_viewers;
            EffectiveForce = data.effective_force;
            Handicap = data.handicap;
        }
    }

    public enum MatchPhase
    {
        Lobby,
        Countdown,
        Fighting,
        Overtime,
        Result,
        Intermission,
        Paused,
        Cancelled
    }
}