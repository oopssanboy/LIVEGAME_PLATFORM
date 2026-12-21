using System;
using UnityEngine;
using ProvinceWar.Core.Models;

namespace ProvinceWar.Core
{
    /// <summary>
    /// Singleton quản lý trạng thái trận đấu.
    /// Nhận RAW JSON từ GatewayClient, parse theo event type.
    /// 
    /// FIX Phase 0: parse từ raw JSON thay vì re-serialize GatewayEvent
    /// (cách cũ mất toàn bộ nested fields như sides, rope).
    /// </summary>
    public class MatchStateManager : MonoBehaviour
    {
        public static MatchStateManager Instance { get; private set; }

        [SerializeField] private GatewayClient gatewayClient;

        public MatchState CurrentState { get; private set; } = new MatchState();

        public event Action<MatchState> OnStateChanged;
        public event Action<TickEvent> OnTickReceived;
        public event Action<MatchStartedEvent> OnMatchStarted;
        public event Action<MatchEndedEvent> OnMatchEnded;
        public event Action<PhaseChangedEvent> OnPhaseChanged;
        public event Action<SkillActivatedEvent> OnSkillActivated;
        public event Action<NoticeEvent> OnNotice;
        public event Action<LobbyOpenedEvent> OnLobbyOpened;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            DontDestroyOnLoad(gameObject);
        }

        private void OnEnable()
        {
            if (gatewayClient != null)
                gatewayClient.OnRawEventReceived += HandleRawEvent;
        }

        private void OnDisable()
        {
            if (gatewayClient != null)
                gatewayClient.OnRawEventReceived -= HandleRawEvent;
        }

        /// <summary>
        /// Nhận raw JSON, parse type trước, rồi parse đúng class.
        /// </summary>
        private void HandleRawEvent(string rawJson)
        {
            try
            {
                var baseEvent = JsonUtility.FromJson<GatewayEvent>(rawJson);
                if (baseEvent == null || string.IsNullOrEmpty(baseEvent.type))
                    return;

                switch (baseEvent.type)
                {
                    case "gateway.welcome":
                        HandleWelcome(JsonUtility.FromJson<WelcomeEvent>(rawJson));
                        break;

                    case "war.match.started":
                        HandleMatchStarted(JsonUtility.FromJson<MatchStartedEvent>(rawJson));
                        break;

                    case "war.tick":
                        HandleTick(JsonUtility.FromJson<TickEvent>(rawJson));
                        break;

                    case "war.match.ended":
                        HandleMatchEnded(JsonUtility.FromJson<MatchEndedEvent>(rawJson));
                        break;

                    case "war.phase.changed":
                        HandlePhaseChanged(JsonUtility.FromJson<PhaseChangedEvent>(rawJson));
                        break;

                    case "war.skill.activated":
                        HandleSkillActivated(JsonUtility.FromJson<SkillActivatedEvent>(rawJson));
                        break;

                    case "war.notice":
                        HandleNotice(JsonUtility.FromJson<NoticeEvent>(rawJson));
                        break;

                    case "war.lobby.opened":
                        HandleLobbyOpened(JsonUtility.FromJson<LobbyOpenedEvent>(rawJson));
                        break;

                    case "war.viewer.joined":
                    case "war.champion.changed":
                    case "war.command.ack":
                        // Chưa cần hiển thị trực tiếp trên Unity
                        break;

                    default:
                        Debug.Log($"[MatchStateManager] Unknown event: {baseEvent.type}");
                        break;
                }
            }
            catch (Exception e)
            {
                Debug.LogError($"[MatchStateManager] Parse error: {e.Message}\n" +
                               $"JSON: {rawJson}");
            }
        }

        private void HandleWelcome(WelcomeEvent welcome)
        {
            Debug.Log($"[MatchStateManager] Welcome: {welcome.message}");
        }

        private void HandleMatchStarted(MatchStartedEvent started)
        {
            CurrentState.UpdateFromStarted(started);
            OnMatchStarted?.Invoke(started);
            OnStateChanged?.Invoke(CurrentState);
        }

        private void HandleTick(TickEvent tick)
        {
            // Bỏ qua snapshot/tick cũ (đặc tả 9.2: version tăng dần)
            if (tick.version < CurrentState.Version)
                return;
            CurrentState.UpdateFromTick(tick);
            OnTickReceived?.Invoke(tick);
            OnStateChanged?.Invoke(CurrentState);
        }

        private void HandleMatchEnded(MatchEndedEvent ended)
        {
            CurrentState.UpdateFromEnded(ended);
            OnMatchEnded?.Invoke(ended);
            OnStateChanged?.Invoke(CurrentState);
        }

        private void HandlePhaseChanged(PhaseChangedEvent phaseEvent)
        {
            CurrentState.UpdateFromPhaseChanged(phaseEvent);
            OnPhaseChanged?.Invoke(phaseEvent);
            OnStateChanged?.Invoke(CurrentState);
        }

        private void HandleSkillActivated(SkillActivatedEvent skill)
        {
            Debug.Log($"[MatchStateManager] Skill tier {skill.tier} ({skill.display_name}) " +
                      $"side={skill.side} applied={skill.applied}");
            OnSkillActivated?.Invoke(skill);
        }

        private void HandleNotice(NoticeEvent notice)
        {
            OnNotice?.Invoke(notice);
        }

        private void HandleLobbyOpened(LobbyOpenedEvent lobby)
        {
            CurrentState.Phase = MatchPhase.Lobby;
            CurrentState.TimeLeft = lobby.duration;
            OnLobbyOpened?.Invoke(lobby);
            OnStateChanged?.Invoke(CurrentState);
        }

        public void SetSessionId(string sessionId)
        {
            if (gatewayClient != null)
                gatewayClient.SetSessionId(sessionId);
        }
    }
}