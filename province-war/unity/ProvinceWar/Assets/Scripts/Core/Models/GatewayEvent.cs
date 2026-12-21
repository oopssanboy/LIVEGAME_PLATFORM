using System;

namespace ProvinceWar.Core.Models
{
    /// <summary>
    /// Base class cho tất cả events từ Gateway.
    /// </summary>
    [Serializable]
    public class GatewayEvent
    {
        public string type;
        public string session_id;
        public string match_id;
        public int version;
        public double timestamp;
    }

    /// <summary>
    /// Event welcome khi kết nối thành công.
    /// </summary>
    [Serializable]
    public class WelcomeEvent : GatewayEvent
    {
        public string role;
        public string client_id;
        public string message;
    }

    /// <summary>
    /// Event tick (gửi mỗi giây).
    /// </summary>
    [Serializable]
    public class TickEvent : GatewayEvent
    {
        public string phase;
        public int time_left;
        public float rope;
        public SidesData sides;
        public EffectData[] effects;
    }

    /// <summary>
    /// Event trận bắt đầu.
    /// </summary>
    [Serializable]
    public class MatchStartedEvent : GatewayEvent
    {
        public string phase;
        public int duration;
        public SideInfo side_a;
        public SideInfo side_b;
    }

    /// <summary>
    /// Event trận kết thúc.
    /// </summary>
    [Serializable]
    public class MatchEndedEvent : GatewayEvent
    {
        public string winner;
        public string winner_name;
        public string end_reason;
        public float final_rope;
    }

    [Serializable]
    public class SidesData
    {
        public SideStateData A;
        public SideStateData B;
    }

    [Serializable]
    public class SideStateData
    {
        public string region;
        public string region_name;
        public int active_viewers;
        public float effective_force;
        public float handicap;
    }

    [Serializable]
    public class SideInfo
    {
        public string region;
        public string name;
    }

    [Serializable]
    public class EffectData
    {
        public string type;
        public string side;
        public float value;
        public int duration;
    }

    /// <summary>
    /// Event thay đổi phase (LOBBY, COUNTDOWN, OVERTIME...).
    /// </summary>
    [Serializable]
    public class PhaseChangedEvent : GatewayEvent
    {
        public string phase;
        public int duration;
    }

    /// <summary>
    /// Event kỹ năng quà tặng được kích hoạt (war.skill.activated).
    /// </summary>
    [Serializable]
    public class SkillActivatedEvent : GatewayEvent
    {
        public string side;
        public int tier;
        public string skill;
        public string display_name;
        public string viewer_id;
        public string viewer_name;
        public float displacement;
        public bool applied;
        public int coins;
    }

    /// <summary>
    /// Event thông báo (war.notice): help, status, leaderboard, que, theo...
    /// </summary>
    [Serializable]
    public class NoticeEvent : GatewayEvent
    {
        public string viewer_id;
        public string kind;
        public string text;
    }

    /// <summary>
    /// Event lobby mở (war.lobby.opened).
    /// </summary>
    [Serializable]
    public class LobbyOpenedEvent : GatewayEvent
    {
        public string phase;
        public int duration;
        public string mode;
        public string help;
    }
}

