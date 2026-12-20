--Halcyon Lancer
Duel.LoadScript("halcyon.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If your opponent controls a monster, or you control a "Halcyon" Xyz or Synchro Monster: Special Summon this card from your hand
	Halcyon.AddSelfSummon(c,id,function(e,tp) return Duel.GetFieldGroupCount(tp,0,LOCATION_MZONE)>0
		or Duel.IsExistingMatchingCard(function(x) return Halcyon.IsKnight(x) and x:IsType(TYPE_XYZ|TYPE_SYNCHRO) end,tp,LOCATION_MZONE,0,1,nil) end)
	--If Normal or Special Summoned: add 1 "Halcyon" Spell/Trap from your Deck
	Halcyon.AddSummonTrigger(c,id,1,CATEGORY_TOHAND+CATEGORY_SEARCH,Halcyon.Locked(Halcyon.SearchTarget(s.thfilter)),Halcyon.SearchOperation(s.thfilter))
	--Used as material for a "Halcyon" Synchro/Xyz: draw 1 card
	Halcyon.AddMaterialTrigger(c,id,2,CATEGORY_DRAW,s.drtg,s.drop):SetProperty(EFFECT_FLAG_DELAY+EFFECT_FLAG_PLAYER_TARGET)
end
s.listed_series={SET_HALCYON}
function s.thfilter(c)
	return c:IsSetCard(SET_HALCYON) and c:IsSpellTrap() and c:IsAbleToHand()
end
function s.drtg(e,tp,eg,ep,ev,re,r,rp,chk)
	if chk==0 then return Duel.IsPlayerCanDraw(tp,1) end
	Duel.SetTargetPlayer(tp)
	Duel.SetTargetParam(1)
	Duel.SetOperationInfo(0,CATEGORY_DRAW,nil,0,tp,1)
	Halcyon.ExtraLock(e,tp)
end
function s.drop(e)
	local p,d=Duel.GetChainInfo(0,CHAININFO_TARGET_PLAYER,CHAININFO_TARGET_PARAM)
	Duel.Draw(p,d,REASON_EFFECT)
end
