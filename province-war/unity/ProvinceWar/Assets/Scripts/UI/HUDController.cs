using UnityEngine;
using UnityEngine.UI;
using TMPro;
using ProvinceWar.Core;
using ProvinceWar.Core.Models;

namespace ProvinceWar.UI
{
    /// <summary>
    /// Điều khiển toàn bộ HUD của trận đấu.
    /// </summary>
    public class HUDController : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private RopeUI ropeUI;
        [SerializeField] private TimerUI timerUI;
        [SerializeField] private SidePanelUI sideAUI;
        [SerializeField] private SidePanelUI sideBUI;
        //[SerializeField] private TopContributorsUI topContributorsUI;
        [SerializeField] private GameObject resultPanel;
        [SerializeField] private TextMeshProUGUI resultText;

        private void OnEnable()
        {
            if (MatchStateManager.Instance != null)
            {
                MatchStateManager.Instance.OnStateChanged += UpdateHUD;
                MatchStateManager.Instance.OnMatchStarted += OnMatchStarted;
                MatchStateManager.Instance.OnMatchEnded += OnMatchEnded;
            }
        }

        private void OnDisable()
        {
            if (MatchStateManager.Instance != null)
            {
                MatchStateManager.Instance.OnStateChanged -= UpdateHUD;
                MatchStateManager.Instance.OnMatchStarted -= OnMatchStarted;
                MatchStateManager.Instance.OnMatchEnded -= OnMatchEnded;
            }
        }

        private void OnMatchStarted(MatchStartedEvent started)
        {
            resultPanel.SetActive(false);
        }

        private void OnMatchEnded(MatchEndedEvent ended)
        {
            resultPanel.SetActive(true);
            string winnerText = ended.winner != null ? $"{ended.winner_name} thắng!" : "Hòa!";
            resultText.text = $"{winnerText}\n({ended.end_reason})";
        }

        private void UpdateHUD(MatchState state)
        {
            if (ropeUI != null) ropeUI.UpdateRope(state.RopePosition);
            if (timerUI != null) timerUI.UpdateTimer(state.TimeLeft, state.Phase);
            if (sideAUI != null) sideAUI.UpdateSide(state.SideA);
            if (sideBUI != null) sideBUI.UpdateSide(state.SideB);
        }
    }
}