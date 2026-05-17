# aliases.sh — AI Operating System shell integration.
# Add this line to ~/.zshrc:   source ~/AI-Agent-Setup/bin/aliases.sh
#
# It puts the AI-OS wrappers on PATH and adds a few short aliases.

export AIOS_ROOT="${AIOS_ROOT:-$HOME/AI-Agent-Setup}"
export AIOS_VAULT="${AIOS_VAULT:-$HOME/AI-Brain/Obsidian-Vault}"

# Prepend bin/ to PATH (idempotent).
case ":$PATH:" in
  *":$AIOS_ROOT/bin:"*) ;;
  *) export PATH="$AIOS_ROOT/bin:$PATH" ;;
esac

# Short aliases for the most-used wrappers.
alias ais='ai-status'
alias ait='ai-test'
alias aim='ai-models'
alias aih='ai-helix'
alias aic='ai-council'
alias aip='ai-project'
alias ocl='openclaw-local'
alias gnx='gitnexus-start'
