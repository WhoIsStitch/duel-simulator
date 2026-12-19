--You Cannot Boogie Down!
Duel.LoadScript("boogie.lua")
local s,id=GetID()
function s.initial_effect(c)
	--If you control a "Boogie Down" Fusion, Synchro, Xyz, or Link Monster: put up to 2 Boogie Tokens on your opponent's field
	local e1=Effect.CreateEffect(c)
	e1:SetDescription(aux.Stringid(id,0))
	e1:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_TOKEN)
	e1:SetType(EFFECT_TYPE_ACTIVATE)
	e1:SetCode(EVENT_FREE_CHAIN)
	e1:SetHintTiming(0,TIMINGS_CHECK_MONSTER|TIMING_END_PHASE)
	e1:SetCountLimit(1,id,EFFECT_COUNT_CODE_OATH)
	e1:SetCondition(function(e,tp) return Boogie.DanceCount(tp)>0 end)
	e1:SetTarget(Boogie.TokenTarget(2))
	e1:SetOperation(Boogie.TokenOperation(2))
	c:RegisterEffect(e1)
end
s.listed_series={SET_BOOGIE_DOWN}
s.listed_names={TOKEN_BOOGIE}
