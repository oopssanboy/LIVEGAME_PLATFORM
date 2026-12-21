using System;
using UnityEngine;
using ProvinceWar.Core.Models;

namespace ProvinceWar.Core
{
    /// <summary>
    /// Singleton quản lý trạng thái trận đấu.
    /// Nhận events từ GatewayClient và cập nhật MatchState.
    /// Bắn events cho UI/Gameplay components.
    /// </summary>
    public class MatchStateManager : MonoBehaviour
    {
        public static MatchStateManager Instance { get; private set; }

        [Header("Dependencies")]
        [SerializeField] private GatewayClient gatewayClient;

        public MatchState CurrentState { get; private set; } = new MatchState();

        // Events
        public event Action<MatchState> OnStateChanged;
        public event Action<TickEvent> OnTickReceived;
        public event Action<MatchStartedEvent> OnMatchStarted;
        public event Action<MatchEndedEvent> OnMatchEnded;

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
            {
                gatewayClient.OnEventReceived += HandleEvent;
            }
        }

        private void OnDisable()
        {
            if (gatewayClient != null)
            {
                gatewayClient.OnEventReceived -= HandleEvent;
            }
        }

        private void HandleEvent(GatewayEvent baseEvent)
        {
            switch (baseEvent.type)
            {
                case "gateway.welcome":
                    HandleWelcome(JsonUtility.FromJson<WelcomeEvent>(baseEvent.ToString()));
                    break;

                case "war.match.started":
                    var startedEvent = ParseEvent<MatchStartedEvent>(baseEvent);
                    HandleMatchStarted(startedEvent);
                    break;

                case "war.tick":
                    var tickEvent = ParseEvent<TickEvent>(baseEvent);
                    HandleTick(tickEvent);
                    break;

                case "war.match.ended":
                    var endedEvent = ParseEvent<MatchEndedEvent>(baseEvent);
                    HandleMatchEnded(endedEvent);
                    break;

                default:
                    Debug.Log($"[MatchStateManager] Unknown event type: {baseEvent.type}");
                    break;
            }
        }

        private T ParseEvent<T>(GatewayEvent baseEvent) where T : GatewayEvent
        {
            // Re-serialize và parse lại để có đầy đủ fields
            var json = JsonUtility.ToJson(baseEvent);
            return JsonUtility.FromJson<T>(json);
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
            Debug.Log($"[MatchStateManager] Match started: {started.side_a.name} vs {started.side_b.name}");
        }

        private void HandleTick(TickEvent tick)
        {
            CurrentState.UpdateFromTick(tick);
            OnTickReceived?.Invoke(tick);
            OnStateChanged?.Invoke(CurrentState);
        }

        private void HandleMatchEnded(MatchEndedEvent ended)
        {
            CurrentState.UpdateFromEnded(ended);
            OnMatchEnded?.Invoke(ended);
            OnStateChanged?.Invoke(CurrentState);
            Debug.Log($"[MatchStateManager] Match ended: {ended.winner_name} wins ({ended.end_reason})");
        }

        /// <summary>
        /// Set session ID từ bên ngoài (ví dụ: từ menu).
        /// </summary>
        public void SetSessionId(string sessionId)
        {
            if (gatewayClient != null)
            {
                // Dùng reflection để set private field
                var field = typeof(GatewayClient).GetField("sessionId", 
                    System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
                field?.SetValue(gatewayClient, sessionId);
            }
        }
    }
}